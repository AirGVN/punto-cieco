/* Punto cieco — il plastico. WebGL2 senza librerie: geometria generata, ombre e luce calcolate sulla pianta.
   La luce delle telecamere è una mappa 2D (gli stessi poligoni di visibilità del motore) che illumina pavimento,
   muri, arredi e personaggi: quello che vedi illuminato è esattamente quello che la telecamera vede. */
import * as PC from './engine.js';
import * as PCR from './render2d.js';

const { KIND, dirAt, isTrip } = PC,
  TAU = Math.PI * 2,
  rad = PC.rad,
  WALL = 0.66,
  PITCH = (50 * Math.PI) / 180,
  FOV = (14 * Math.PI) / 180;
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const C = {
  white: hex('#ffffff'),
  wall: hex('#f3f4f3'),
  cap: hex('#fdfdfc'),
  g1: hex('#e3e7e6'),
  g2: hex('#c9d0cf'),
  g3: hex('#9aa5a5'),
  g4: hex('#5f6b6c'),
  ink: hex('#17191a'),
  yel: hex('#ffc917'),
  leaf: hex('#2f6b69'),
  leaf2: hex('#417f7b'),
  wood: hex('#e9dfcd')
};

/* ---------- costruttore di geometria ---------- */
class Geo {
  constructor(n) {
    this.a = new Float32Array(n || 40000);
    this.n = 0;
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    this.st = [];
    this.mat = 0;
  }
  reset() {
    this.n = 0;
    this.m = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
    this.st.length = 0;
    this.mat = 0;
    return this;
  }
  push() {
    this.st.push(this.m.slice());
    return this;
  }
  pop() {
    this.m = this.st.pop();
    return this;
  }
  move(x, y, z) {
    const m = this.m;
    m[9] += m[0] * x + m[3] * y + m[6] * z;
    m[10] += m[1] * x + m[4] * y + m[7] * z;
    m[11] += m[2] * x + m[5] * y + m[8] * z;
    return this;
  }
  scale(x, y, z) {
    const m = this.m;
    if (y === undefined) y = z = x;
    m[0] *= x;
    m[1] *= x;
    m[2] *= x;
    m[3] *= y;
    m[4] *= y;
    m[5] *= y;
    m[6] *= z;
    m[7] *= z;
    m[8] *= z;
    return this;
  }
  rot(i, j, a) {
    const m = this.m,
      c = Math.cos(a),
      s = Math.sin(a);
    for (let k = 0; k < 3; k++) {
      const p = m[i * 3 + k],
        q = m[j * 3 + k];
      m[i * 3 + k] = p * c + q * s;
      m[j * 3 + k] = q * c - p * s;
    }
    return this;
  }
  rx(a) {
    return this.rot(1, 2, a);
  }
  ry(a) {
    return this.rot(2, 0, a);
  }
  rz(a) {
    return this.rot(0, 1, a);
  }
  v(x, y, z, nx, ny, nz, c) {
    if (this.n + 10 > this.a.length) {
      const b = new Float32Array(this.a.length * 2);
      b.set(this.a);
      this.a = b;
    }
    const m = this.m,
      a = this.a;
    let i = this.n;
    a[i++] = m[0] * x + m[3] * y + m[6] * z + m[9];
    a[i++] = m[1] * x + m[4] * y + m[7] * z + m[10];
    a[i++] = m[2] * x + m[5] * y + m[8] * z + m[11];
    a[i++] = m[0] * nx + m[3] * ny + m[6] * nz;
    a[i++] = m[1] * nx + m[4] * ny + m[7] * nz;
    a[i++] = m[2] * nx + m[5] * ny + m[8] * nz;
    a[i++] = c[0];
    a[i++] = c[1];
    a[i++] = c[2];
    a[i++] = this.mat;
    this.n = i;
  }
  quad(p, n, c) {
    const [a, b, d, e] = p,
      v = q => this.v(q[0], q[1], q[2], n[0], n[1], n[2], c);
    v(a);
    v(b);
    v(d);
    v(a);
    v(d);
    v(e);
    return this;
  }
  /* parallelepipedo con spigoli superiori smussati; f = facce da saltare (stringa n s e w b) */
  box(x, y, z, w, h, d, c, r, top, f) {
    r = Math.min(r || 0, w / 2, d / 2, h);
    f = f || '';
    const X = x + w,
      Y = y + h,
      Z = z + d,
      t = top || c,
      y1 = Y - r,
      q = Math.SQRT1_2;
    this.quad(
      [
        [x + r, Y, z + r],
        [x + r, Y, Z - r],
        [X - r, Y, Z - r],
        [X - r, Y, z + r]
      ],
      [0, 1, 0],
      t
    );
    if (!f.includes('s'))
      this.quad(
        [
          [x, y, Z],
          [X, y, Z],
          [X, y1, Z],
          [x, y1, Z]
        ],
        [0, 0, 1],
        c
      );
    if (!f.includes('n'))
      this.quad(
        [
          [X, y, z],
          [x, y, z],
          [x, y1, z],
          [X, y1, z]
        ],
        [0, 0, -1],
        c
      );
    if (!f.includes('e'))
      this.quad(
        [
          [X, y, Z],
          [X, y, z],
          [X, y1, z],
          [X, y1, Z]
        ],
        [1, 0, 0],
        c
      );
    if (!f.includes('w'))
      this.quad(
        [
          [x, y, z],
          [x, y, Z],
          [x, y1, Z],
          [x, y1, z]
        ],
        [-1, 0, 0],
        c
      );
    if (r) {
      this.quad(
        [
          [x, y1, Z],
          [X, y1, Z],
          [X - r, Y, Z - r],
          [x + r, Y, Z - r]
        ],
        [0, q, q],
        t
      );
      this.quad(
        [
          [X, y1, z],
          [x, y1, z],
          [x + r, Y, z + r],
          [X - r, Y, z + r]
        ],
        [0, q, -q],
        t
      );
      this.quad(
        [
          [X, y1, Z],
          [X, y1, z],
          [X - r, Y, z + r],
          [X - r, Y, Z - r]
        ],
        [q, q, 0],
        t
      );
      this.quad(
        [
          [x, y1, z],
          [x, y1, Z],
          [x + r, Y, Z - r],
          [x + r, Y, z + r]
        ],
        [-q, q, 0],
        t
      );
    }
    return this;
  }
  lathe(x, z, pts, c, n) {
    n = n || 16;
    for (let k = 0; k < pts.length - 1; k++) {
      const [r0, y0, c0] = pts[k],
        [r1, y1] = pts[k + 1],
        L = Math.hypot(r1 - r0, y1 - y0) || 1,
        nr = (y1 - y0) / L,
        ny = -(r1 - r0) / L,
        col = c0 || c;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU,
          b = ((i + 1) / n) * TAU,
          ca = Math.cos(a),
          sa = Math.sin(a),
          cb = Math.cos(b),
          sb = Math.sin(b),
          v = (r, y, u, w) => this.v(x + r * u, y, z + r * w, u * nr, ny, w * nr, col);
        v(r0, y0, ca, sa);
        v(r1, y1, cb, sb);
        v(r0, y0, cb, sb);
        v(r0, y0, ca, sa);
        v(r1, y1, ca, sa);
        v(r1, y1, cb, sb);
      }
    }
    return this;
  }
  ball(x, y, z, rx, ry, rz, c, n) {
    n = n || 12;
    const h = n >> 1;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < n; i++) {
        const p = (I, J) => {
          const t = (J / h) * Math.PI,
            a = (I / n) * TAU,
            X = Math.sin(t) * Math.cos(a),
            Y = Math.cos(t),
            Z = Math.sin(t) * Math.sin(a);
          this.v(x + X * rx, y + Y * ry, z + Z * rz, (X / rx) * ry, Y, (Z / rz) * ry, c);
        };
        p(i, j);
        p(i + 1, j + 1);
        p(i + 1, j);
        p(i, j);
        p(i, j + 1);
        p(i + 1, j + 1);
      }
    return this;
  }
  limb(x0, y0, z0, x1, y1, z1, r0, r1, c, n) {
    n = n || 8;
    const dx = x1 - x0,
      dy = y1 - y0,
      dz = z1 - z0,
      L = Math.hypot(dx, dy, dz) || 1,
      ux = dx / L,
      uy = dy / L,
      uz = dz / L;
    let ax = Math.abs(uy) > 0.9 ? 1 : 0,
      ay = ax ? 0 : 1,
      px = ay * uz,
      py = -ax * uz,
      pz = ax * uy - ay * ux;
    const q = Math.hypot(px, py, pz);
    px /= q;
    py /= q;
    pz /= q;
    const wx = uy * pz - uz * py,
      wy = uz * px - ux * pz,
      wz = ux * py - uy * px;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU,
        b = ((i + 1) / n) * TAU,
        f = (t, e) => {
          const ca = Math.cos(t),
            sa = Math.sin(t),
            nx = px * ca + wx * sa,
            ny = py * ca + wy * sa,
            nz = pz * ca + wz * sa,
            r = e ? r1 : r0;
          this.v((e ? x1 : x0) + nx * r, (e ? y1 : y0) + ny * r, (e ? z1 : z0) + nz * r, nx, ny, nz, c);
        };
      f(a, 0);
      f(b, 1);
      f(b, 0);
      f(a, 0);
      f(a, 1);
      f(b, 1);
    }
    this.ball(x0, y0, z0, r0, r0, r0, c, n);
    this.ball(x1, y1, z1, r1, r1, r1, c, n);
    return this;
  }
}

/* ---------- arredi ---------- */
function furniture(g, c, X, Z, m) {
  const same = (a, b) => m.ch[(Z + b) * m.W + X + a] === c,
    W = same(-1, 0),
    E = same(1, 0),
    N = same(0, -1),
    S = same(0, 1),
    i = 0.07,
    x0 = W ? X : X + i,
    x1 = E ? X + 1 : X + 1 - i,
    z0 = N ? Z : Z + i,
    z1 = S ? Z + 1 : Z + 1 - i,
    w = x1 - x0,
    d = z1 - z0,
    sk = (W ? 'w' : '') + (E ? 'e' : '') + (N ? 'n' : '') + (S ? 's' : ''),
    R = (X * 7 + Z * 13) % 11;
  const wallAt = (a, b) => m.ch[(Z + b) * m.W + X + a] === '#';
  if (c === 'S') {
    const h = WALL * 0.98,
      face = !S;
    g.box(x0, 0, z0, w, h, d - (face ? 0.16 : 0), C.white, 0, C.g1, sk + (face ? '' : ''));
    if (face) {
      const zf = z1 - 0.16;
      if (!W) g.box(x0, 0, zf, 0.04, h, 0.16, C.white, 0, C.g1);
      if (!E) g.box(x1 - 0.04, 0, zf, 0.04, h, 0.16, C.white, 0, C.g1);
      g.box(x0, h - 0.04, zf, w, 0.04, 0.16, C.white, 0, C.g1);
      for (let r = 0; r < 3; r++) {
        const y = 0.02 + r * 0.225;
        g.box(x0, y, zf, w, 0.025, 0.15, C.white);
        let x = x0 + 0.07,
          k = R + r * 3;
        while (x < x1 - 0.12) {
          const bw = 0.07 + ((k * 7) % 5) * 0.016,
            bh = 0.11 + ((k * 5) % 4) * 0.02;
          if (k % 7 !== 3)
            g.box(x, y + 0.025, zf, bw, bh, 0.09 + (k % 3) * 0.015, k % 13 === 5 ? C.yel : [C.g3, C.g2, C.g3, C.g4, C.g2][k % 5]);
          x += bw + 0.008;
          k++;
        }
      }
    }
  } else if (c === 'R') {
    const h = WALL * 0.98;
    g.box(x0, 0, z0, w, h, d, C.ink, 0.02, C.g4, sk);
    if (!S)
      for (let r = 0; r < 6; r++) {
        g.box(X + 0.14, 0.06 + r * 0.105, z1, 0.72, 0.075, 0.012, C.g4);
        g.mat = 1;
        g.box(X + 0.19 + ((R + r) % 4) * 0.05, 0.085 + r * 0.105, z1 + 0.012, 0.035, 0.02, 0.004, C.yel);
        g.mat = 0;
      }
  } else if (c === 'K') {
    g.box(
      x0 + (W ? 0 : 0.05),
      0,
      z0 + (N ? 0 : 0.05),
      w - (W ? 0 : 0.05) - (E ? 0 : 0.05),
      0.36,
      d - (N ? 0 : 0.05) - (S ? 0 : 0.05),
      C.g1,
      0,
      C.g1,
      sk
    );
    g.box(x0, 0.36, z0, w, 0.05, d, C.white, W || E || N || S ? 0 : 0.015, C.white, sk);
    if (R % 3 === 0)
      g.lathe(
        X + 0.5,
        Z + 0.5,
        [
          [0, 0.41],
          [0.12, 0.41],
          [0.15, 0.5],
          [0.13, 0.5],
          [0.1, 0.44],
          [0, 0.44]
        ],
        C.g3,
        14
      );
  } else if (c === 'T') {
    g.box(x0, 0.3, z0, w, 0.05, d, C.white, W || E || N || S ? 0 : 0.02, C.white, sk);
    const L = (x, z) => g.box(x, 0, z, 0.055, 0.3, 0.055, C.g3);
    if (!W && !N) L(x0 + 0.04, z0 + 0.04);
    if (!E && !N) L(x1 - 0.095, z0 + 0.04);
    if (!W && !S) L(x0 + 0.04, z1 - 0.095);
    if (!E && !S) L(x1 - 0.095, z1 - 0.095);
    if (R % 4 === 1)
      g.lathe(
        X + 0.5,
        Z + 0.5,
        [
          [0, 0.35],
          [0.05, 0.35],
          [0.075, 0.42],
          [0.04, 0.5],
          [0.055, 0.54],
          [0, 0.54]
        ],
        C.g4,
        12
      );
  } else if (c === 'C') {
    g.box(x0, 0.28, z0, w, 0.045, d, C.white, W || E ? 0 : 0.015, C.white, sk);
    if (!W) g.box(x0 + 0.03, 0, z0 + 0.08, 0.05, 0.28, d - 0.16, C.g2);
    if (!E) g.box(x1 - 0.08, 0, z0 + 0.08, 0.05, 0.28, d - 0.16, C.g2);
    g.box(X + 0.24, 0.39, Z + 0.26, 0.52, 0.3, 0.035, C.ink, 0.01);
    g.box(X + 0.47, 0.32, Z + 0.24, 0.06, 0.1, 0.04, C.g4);
    g.mat = 0.55;
    g.box(X + 0.265, 0.415, Z + 0.295, 0.47, 0.25, 0.004, C.g3);
    g.mat = 0;
    g.box(X + 0.3, 0.325, Z + 0.58, 0.32, 0.015, 0.12, C.g2);
    g.box(X + 0.68, 0.325, Z + 0.6, 0.06, 0.015, 0.08, C.g2);
  } else if (c === 'O') {
    const vert = (N || S) && !(W || E);
    if (vert) {
      const left = !wallAt(1, 0);
      const bx = left ? x0 : x1 - 0.24;
      g.box(x0, 0.06, z0, w, 0.2, d, C.g2, 0, C.g2, sk);
      g.box(bx, 0.06, z0, 0.24, 0.42, d, C.g3, 0.05, C.g3, sk);
      g.box(left ? x0 + 0.25 : x0 + 0.02, 0.24, z0 + 0.03, w - 0.28, 0.09, d - 0.06, C.g1, 0.035);
      if (!N) g.box(x0, 0.06, z0, w, 0.3, 0.14, C.g3, 0.04);
      if (!S) g.box(x0, 0.06, z1 - 0.14, w, 0.3, 0.14, C.g3, 0.04);
    } else {
      g.box(x0, 0.06, z0, w, 0.2, d, C.g2, 0, C.g2, sk);
      g.box(x0, 0.06, z0, w, 0.42, 0.24, C.g3, 0.05, C.g3, sk);
      g.box(x0 + 0.03, 0.24, z0 + 0.25, w - 0.06, 0.09, d - 0.28, C.g1, 0.035);
      if (!W) g.box(x0, 0.06, z0, 0.14, 0.3, d, C.g3, 0.04);
      if (!E) g.box(x1 - 0.14, 0.06, z0, 0.14, 0.3, d, C.g3, 0.04);
    }
    if (R % 5 === 0) {
      g.push()
        .move(X + 0.5, 0.4, Z + 0.42)
        .ry(0.4)
        .rx(-0.5);
      g.box(-0.13, -0.04, -0.12, 0.26, 0.07, 0.24, C.yel, 0.03);
      g.pop();
    }
  } else if (c === 'B') {
    g.box(x0, 0.04, z0, w, 0.14, d, C.g3, 0, C.g3, sk);
    g.box(
      x0 + (W ? 0 : 0.03),
      0.18,
      z0 + (N ? 0 : 0.03),
      w - (W ? 0 : 0.03) - (E ? 0 : 0.03),
      0.13,
      d - (N ? 0 : 0.03) - (S ? 0 : 0.03),
      C.white,
      0,
      C.white,
      sk
    );
    if (!N) {
      g.box(x0, 0.04, z0, w, 0.46, 0.07, C.g4, 0, C.g4, sk.replace('n', ''));
      g.box(X + 0.14, 0.3, Z + 0.16, 0.72, 0.09, 0.32, C.white, 0.04, C.g1);
    }
    if (!S) {
      g.box(x0 + (W ? 0 : 0.015), 0.19, z0 + 0.05, w - (W ? 0 : 0.015) - (E ? 0 : 0.015), 0.135, d - 0.06, C.g2, 0, C.g2, sk);
      if ((W && !E) || (!W && !E)) g.box(x0, 0.325, z0 + 0.05, w - 0.015, 0.012, 0.16, C.yel);
    }
  } else if (c === 'P') {
    g.lathe(
      X + 0.5,
      Z + 0.5,
      [
        [0, 0.001],
        [0.13, 0.001],
        [0.19, 0.26],
        [0.15, 0.26],
        [0.14, 0.22],
        [0, 0.22]
      ],
      C.white,
      18
    );
    for (let k = 0; k < 11; k++) {
      const a = k * 2.4 + R,
        t = 0.45 + (k % 4) * 0.2,
        L = 0.3 + (k % 3) * 0.07;
      g.push()
        .move(X + 0.5, 0.22, Z + 0.5)
        .ry(a)
        .rx(t);
      g.ball(0, L * 0.75, 0, 0.065, L * 0.62, 0.022, k % 2 ? C.leaf : C.leaf2, 8);
      g.pop();
    }
  }
}
const LOOT = {
  gem(g) {
    g.lathe(
      0,
      0,
      [
        [0, -0.24],
        [0.21, 0.03],
        [0.13, 0.15],
        [0, 0.15]
      ],
      C.yel,
      6
    );
  },
  wheel(g) {
    g.lathe(
      0,
      0,
      [
        [0, -0.12],
        [0.25, -0.12],
        [0.27, -0.08],
        [0.27, 0.08],
        [0.25, 0.12],
        [0, 0.12]
      ],
      C.yel,
      26
    );
    g.lathe(
      0,
      0,
      [
        [0.1, 0.121],
        [0.13, 0.124],
        [0.13, 0.121]
      ],
      C.white,
      20
    );
  },
  jar(g) {
    g.lathe(
      0,
      0,
      [
        [0, -0.17],
        [0.17, -0.17],
        [0.19, -0.1],
        [0.19, 0.06],
        [0.14, 0.12]
      ],
      C.yel,
      18
    );
    g.lathe(
      0,
      0,
      [
        [0.16, 0.11],
        [0.16, 0.19],
        [0, 0.2]
      ],
      C.white,
      18
    );
  },
  paper(g) {
    g.rx(-0.35);
    g.box(-0.17, -0.2, -0.02, 0.34, 0.42, 0.035, C.yel, 0.01);
    for (let i = 0; i < 4; i++) g.box(-0.11, 0.1 - i * 0.075, 0.015, i === 3 ? 0.12 : 0.22, 0.02, 0.006, C.ink);
  },
  frame(g) {
    g.rx(-0.3);
    g.box(-0.27, -0.2, -0.03, 0.54, 0.42, 0.05, C.yel, 0.015);
    g.box(-0.2, -0.13, 0.02, 0.4, 0.28, 0.006, C.white);
    g.push().move(-0.06, -0.12, 0.03).box(-0.05, 0, 0, 0.1, 0.16, 0.004, C.g4);
    g.box(0.05, 0, 0, 0.13, 0.1, 0.004, C.g3);
    g.pop();
    g.ball(0.1, 0.08, 0.03, 0.035, 0.035, 0.01, C.yel, 10);
  },
  disk(g) {
    g.rx(-0.3);
    g.box(-0.15, -0.21, -0.04, 0.3, 0.42, 0.08, C.yel, 0.02);
    g.push()
      .move(0, 0.05, 0.042)
      .rx(Math.PI / 2);
    g.lathe(
      0,
      0,
      [
        [0, 0.006],
        [0.1, 0.006],
        [0.1, 0]
      ],
      C.white,
      20
    );
    g.pop();
  },
  safe(g) {
    g.box(-0.2, -0.2, -0.17, 0.4, 0.4, 0.34, C.yel, 0.03);
    g.push()
      .move(0, 0, 0.17)
      .rx(Math.PI / 2);
    g.lathe(
      0,
      0,
      [
        [0, 0.04],
        [0.08, 0.04],
        [0.09, 0]
      ],
      C.white,
      18
    );
    g.pop();
    g.box(-0.012, -0.07, 0.2, 0.024, 0.14, 0.012, C.ink);
  },
  cup(g) {
    g.lathe(
      0,
      0,
      [
        [0, -0.22],
        [0.12, -0.22],
        [0.12, -0.17],
        [0.035, -0.13],
        [0.03, -0.03],
        [0.13, 0.04],
        [0.17, 0.22],
        [0.14, 0.22],
        [0.1, 0.07],
        [0, 0.04]
      ],
      C.yel,
      20
    );
  },
  mask(g) {
    g.ball(0, 0.01, 0, 0.2, 0.23, 0.19, C.yel, 18);
    g.ball(0, 0.04, 0.1, 0.13, 0.055, 0.11, C.white, 14);
  }
};
const lootOf = {
  tabacchi: 'paper',
  forno: 'jar',
  gioielleria: 'gem',
  canonica: 'paper',
  gattara: 'paper',
  caseificio: 'wheel',
  archivio: 'paper',
  tronchese: 'safe',
  museo: 'frame',
  datacenter: 'disk',
  villa: 'cup',
  ultimo: 'mask'
};

/* ---------- personaggi ---------- */
function thief(g, o) {
  // origine ai piedi, guarda verso +z
  const w = o.still ? 0 : Math.sin(o.walk * Math.PI),
    b = o.still ? Math.sin(o.t * 2) * 0.006 : Math.abs(Math.cos(o.walk * Math.PI)) * 0.035,
    k = C.ink;
  g.mat = 2;
  g.scale(1.42);
  g.limb(-0.07, 0.22 + b, 0, -0.075, 0.05, w * 0.12, 0.06, 0.055, k);
  g.limb(0.07, 0.22 + b, 0, 0.075, 0.05, -w * 0.12, 0.06, 0.055, k);
  g.lathe(
    0,
    0,
    [
      [0, 0.14 + b],
      [0.13, 0.17 + b],
      [0.155, 0.27 + b],
      [0.13, 0.4 + b],
      [0.08, 0.47 + b],
      [0, 0.48 + b]
    ],
    k,
    16
  );
  g.limb(-0.14, 0.38 + b, 0, -0.18, 0.24 + b, -w * 0.1 + 0.04, 0.042, 0.038, k);
  g.limb(0.14, 0.38 + b, 0, 0.18, 0.24 + b, w * 0.1 + 0.04, 0.042, 0.038, k);
  g.ball(0, 0.62 + b, 0, 0.175, 0.17, 0.17, k, 18);
  g.mat = 0;
  g.ball(0, 0.63 + b, 0.055, 0.145, 0.055, 0.135, C.white, 16);
  g.ball(-0.05, 0.632 + b, 0.178, 0.02, 0.028, 0.015, C.ink, 8);
  g.ball(0.05, 0.632 + b, 0.178, 0.02, 0.028, 0.015, C.ink, 8);
  g.mat = 0.25;
  g.ball(0, 0.475 + b, 0, 0.125, 0.045, 0.12, C.yel, 14);
  let px = 0.05,
    py = 0.47 + b,
    pz = -0.11;
  for (let i = 0; i < 5; i++) {
    const nx = px + Math.sin(o.t * 6 + i * 0.9) * 0.022,
      ny = py - (o.still ? 0.062 : 0.016),
      nz = pz - (o.still ? 0.02 : 0.075);
    g.limb(px, py, pz, nx, ny, nz, 0.034 - i * 0.003, 0.031 - i * 0.003, C.yel, 6);
    px = nx;
    py = ny;
    pz = nz;
  }
  g.mat = 0;
  if (o.bag) {
    g.ball(-0.02, 0.36 + b, -0.2, 0.15, 0.16, 0.13, C.white, 14);
    g.limb(-0.02, 0.5 + b, -0.17, 0.06, 0.45 + b, -0.02, 0.03, 0.02, C.white, 6);
  }
}
function cat(g, o) {
  g.mat = 2;
  g.scale(1.45);
  const k = C.ink,
    w = o.sit ? 0 : o.walk * TAU,
    t = o.t,
    s = Math.sin;
  let hx = 0,
    hy,
    hz;
  if (o.sit) {
    g.ball(0, 0.14, -0.02, 0.1, 0.15, 0.12, k, 14);
    g.ball(0, 0.24, 0.05, 0.075, 0.11, 0.075, k, 12);
    hy = 0.38;
    hz = 0.08;
    for (const x of [-0.045, 0.045]) g.limb(x, 0.16, 0.1, x, 0.025, 0.12, 0.025, 0.028, k, 6);
    let p = [0.06, 0.04, -0.12];
    for (let i = 0; i < 6; i++) {
      const a = i * 0.5 + 0.3,
        q = [
          p[0] + Math.cos(a) * 0.05,
          0.035 + (i > 3 ? (i - 3) * 0.02 * (1 + s(t * 3)) : 0),
          p[2] - Math.sin(a) * 0.03 + (i > 2 ? 0.03 : 0)
        ];
      g.limb(...p, ...q, 0.026, 0.024, k, 6);
      p = q;
    }
  } else {
    g.ball(0, 0.2 + s(w * 2) * 0.004, -0.02, 0.085, 0.085, 0.19, k, 14);
    hy = 0.3;
    hz = 0.2;
    for (const [x, z, f] of [
      [-0.05, 0.12, 0],
      [0.05, 0.12, Math.PI],
      [-0.05, -0.14, Math.PI],
      [0.05, -0.14, 0]
    ])
      g.limb(x, 0.17, z, x, 0.025, z + s(w + f) * 0.05, 0.028, 0.024, k, 6);
    let p = [0, 0.22, -0.19];
    for (let i = 0; i < 7; i++) {
      const q = [p[0] + s(t * 2.4 + i * 0.6) * 0.014, p[1] + 0.02 + i * 0.008, p[2] - 0.055 + i * 0.009];
      g.limb(...p, ...q, 0.025 - i * 0.001, 0.024 - i * 0.001, k, 6);
      p = q;
    }
  }
  g.ball(hx, hy, hz, 0.092, 0.083, 0.085, k, 14);
  for (const x of [-1, 1]) {
    g.push()
      .move(x * 0.055, hy + 0.055, hz - 0.005)
      .rz(-x * 0.22);
    g.lathe(
      0,
      0,
      [
        [0.036, 0],
        [0, 0.085]
      ],
      k,
      4
    );
    g.pop();
  }
  g.ball(0, hy - 0.02, hz + 0.075, 0.035, 0.025, 0.025, k, 8);
  g.mat = 1;
  if (s(t * 0.9) < 0.97) for (const x of [-0.035, 0.035]) g.ball(x, hy + 0.012, hz + 0.073, 0.017, 0.022, 0.012, C.yel, 8);
  g.mat = 0;
}
function tripwire(g, d, len, off, t) {
  // barriera e tappeto: origine al centro della casella
  if (d.k === 'mat') {
    g.box(-0.42, 0, -0.42, 0.84, 0.028, 0.84, C.g4, 0.012, C.g4);
    g.mat = off ? 0 : 0.5;
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        g.box(x < 0 ? -0.38 : 0.2, 0.028, z < 0 ? -0.38 : 0.34, 0.18, 0.004, 0.04, off ? C.g3 : C.yel);
        g.box(x < 0 ? -0.38 : 0.34, 0.028, z < 0 ? -0.38 : 0.2, 0.04, 0.004, 0.18, off ? C.g3 : C.yel);
      }
    g.mat = 0;
    return;
  }
  g.push().ry(-rad(d.a));
  const a = -0.44,
    b = len - 0.56;
  for (const x of [a, b]) {
    g.box(x - 0.05, 0, -0.07, 0.1, 0.56, 0.14, C.ink, 0.02);
    g.mat = off ? 0 : 0.6;
    g.box(x - 0.055, 0.2, -0.03, 0.11, 0.06, 0.06, off ? C.g3 : C.yel);
    g.box(x - 0.055, 0.4, -0.03, 0.11, 0.06, 0.06, off ? C.g3 : C.yel);
    g.mat = 0;
  }
  if (!off) {
    g.mat = 1;
    const w = 0.009 + 0.003 * Math.sin(t * 9);
    for (const y of [0.23, 0.43]) g.box(a, y - w, -w, b - a, w * 2, w * 2, C.yel);
    g.mat = 0;
  }
  g.pop();
}
function device(g, d, dir, off, t) {
  // origine: punto di montaggio, parete verso -z locale prima della rotazione
  const y = d.k === 'contact' ? 0 : 0.66,
    body = off ? C.g3 : C.yel;
  g.mat = 0;
  if (d.k === 'pir') {
    g.scale(1.3, 1, 1.3);
    g.lathe(
      0,
      0,
      [
        [0, y - 0.02],
        [0.13, y - 0.02],
        [0.13, y + 0.03],
        [0, y + 0.03]
      ],
      C.white,
      20
    );
    g.mat = off ? 0 : 0.3;
    g.ball(0, y - 0.02, 0, 0.1, 0.1, 0.1, body, 16);
    g.mat = 0;
    g.ball(0, y - 0.1, 0.05, 0.025, 0.025, 0.025, C.ink, 8);
    return;
  }
  g.mat = off ? 0 : 0.35;
  g.lathe(
    0,
    0,
    [
      [0.05, y + 0.1],
      [0.05, y + 0.06],
      [0.022, y + 0.06],
      [0.022, y - 0.02]
    ],
    C.ink,
    10
  );
  g.push()
    .move(0, y - 0.03, 0)
    .ry(Math.PI / 2 - rad(dir))
    .rx(off ? 1.1 : 0.34)
    .scale(1.35);
  if (d.k === 'ptz') {
    g.ball(0, 0, 0, 0.15, 0.15, 0.15, body, 18);
    g.lathe(
      0,
      0,
      [
        [0.16, 0.05],
        [0.17, 0.07],
        [0.16, 0.09],
        [0.13, 0.09]
      ],
      C.ink,
      20
    );
    g.push().rx(Math.PI / 2);
    g.lathe(
      0,
      0,
      [
        [0.085, 0.1],
        [0.085, 0.17],
        [0.06, 0.17],
        [0.055, 0.14],
        [0, 0.14]
      ],
      C.ink,
      16
    );
    g.pop();
  } else {
    const w = d.k === 'wide' ? 0.3 : 0.2;
    g.box(-w / 2, -0.08, -0.2, w, 0.17, 0.3, body, 0.03);
    g.box(-w / 2 - 0.02, 0.09, -0.2, w + 0.04, 0.02, 0.36, body, 0.01);
    g.push().rx(Math.PI / 2);
    if (d.k === 'wide') {
      for (const x of [-0.075, 0.075])
        g.lathe(
          x,
          0,
          [
            [0.06, 0.08],
            [0.07, 0.15],
            [0.05, 0.15],
            [0.04, 0.12],
            [0, 0.12]
          ],
          C.ink,
          14
        );
    } else
      g.lathe(
        0,
        0,
        [
          [0.07, 0.08],
          [0.085, 0.17],
          [0.06, 0.17],
          [0.05, 0.13],
          [0, 0.13]
        ],
        C.ink,
        16
      );
    g.pop();
    g.mat = 1;
    if (!off && Math.sin(t * 4) > -0.2) g.ball(w * 0.33, 0.055, 0.1, 0.014, 0.014, 0.014, C.white, 6);
    g.mat = 0;
  }
  g.pop();
}

/* ---------- programma ---------- */
const VS = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in vec3 n;layout(location=2) in vec3 c;layout(location=3) in float m;
uniform mat4 uVP;uniform float uRise;uniform vec2 uSize;out vec3 vP,vN,vC;out float vM;
void main(){vec3 q=p;float k=clamp(uRise*2.2-(p.x/uSize.x+p.z/uSize.y)*.6,0.,1.);float e=1.+2.2*pow(k-1.,3.)+1.2*pow(k-1.,2.);q.y*=max(e,.001);vP=q;vN=n;vC=c;vM=m;gl_Position=uVP*vec4(q,1.);}`;
const FS = `#version 300 es
precision highp float;in vec3 vP,vN,vC;in float vM;out vec4 o;uniform float uNight,uFloor,uAlpha;uniform vec2 uSize;uniform vec3 uEye,uBg;uniform vec2 uFeed;uniform sampler2D uTex,uLight,uDecal,uShade;
void main(){
 vec3 N=normalize(vN),V=normalize(uEye-vP);vec2 uv=vP.xz/uSize;
 if(uFloor>1.5){vec2 d=abs(vP.xz-uSize*.5-vec2(.55,.75))-uSize*.5;float s=length(max(d,0.))+min(max(d.x,d.y),0.);float a=exp(-max(s,0.)*1.15)*.30*texture(uShade,clamp((vP.xz-vec2(.5,.6))/uSize,.01,.99)).b;o=vec4(uBg*(1.-a*(1.-.25*uNight))+(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/200.,1.);return;}
 vec3 base=vC,L=normalize(vec3(-.5,.78,-.38));float sh=1.,ao=1.;vec2 luv=uv;
 if(uFloor>.5){base=texture(uTex,uv).rgb;vec4 s=texture(uShade,uv);sh=1.-s.r*.62;ao=1.-s.g*.5;}
 else luv=(vP.xz+N.xz*.07)/uSize;
 vec2 li=texture(uLight,luv).rg;float inb=step(0.,luv.x)*step(luv.x,1.)*step(0.,luv.y)*step(luv.y,1.);li*=inb;
 float dif=max(dot(N,L),0.),sky=.5+.5*N.y;float vert=uFloor>.5?1.:mix(.78+.22*smoothstep(0.,.55,vP.y),1.,step(.7,N.y));
 vec3 day;if(uFloor>.5){day=base*mix(vec3(.80,.84,.87),vec3(1.),sh)*ao;float y=clamp(li.r+li.g*.75,0.,1.);day=mix(day,day*vec3(1.,.80,.13)*1.04,y*.92);}
 else{day=base*(.60+.16*sky+.28*dif)*vert;day=mix(day,day*vec3(1.,.85,.4),clamp(li.r,0.,1.)*.35*(1.-step(.7,N.y)*.0));}
 vec3 amb=uFloor>.5?vec3(.105,.235,.262)*(.55+.45*sh)*ao:vec3(.075,.175,.198)*(.55+.5*sky+.35*dif)*vert;
 float fall=uFloor>.5?1.:clamp(1.15-vP.y*.35,0.,1.)*(.55+.45*max(N.y,abs(N.z)));
 vec3 lit=base*vec3(.86,.985,1.)*(1.-exp(-1.5*li.r))*fall*mix(.75,1.,ao);
 vec3 nig=base*amb*1.6+lit*.95;
 if(uFloor<.5&&vP.y>.655&&N.y>.9&&vM==0.)nig=mix(nig,vec3(.022,.066,.082),.82);
 if(vM>1.5){float f=pow(1.-max(dot(N,V),0.),2.2);nig=max(nig,vec3(.055,.10,.12))+vec3(.75,.95,1.)*f*1.25;day+=vec3(1.)*f*.16;}
 else if(vM>0.){nig=mix(nig,base*vec3(1.,.86,.72),vM);}
 vec3 col=mix(day,nig,uNight);
 if(uFloor>.5){vec4 dc=texture(uDecal,uv);col=col*(1.-dc.a)+dc.rgb;}
 if(uFeed.x>0.){float l=dot(col,vec3(.3,.59,.11));l=1.-exp(-l*mix(1.35,1.5,uNight));l=.03+.86*l;l+=(fract(sin(dot(gl_FragCoord.xy+uFeed.y,vec2(12.9898,78.233)))*43758.5453)-.5)*.07;l*=.965+.035*sin(gl_FragCoord.y*1.6);col=vec3(l)*vec3(.94,1.,.97);}
 o=vec4(col,uAlpha);}`;
const VS2 = `#version 300 es
layout(location=0) in vec3 p;layout(location=1) in float a;uniform mat4 uVP;out float vA;void main(){vA=a;gl_Position=uVP*vec4(p,1.);}`;
const FS2 = `#version 300 es
precision mediump float;in float vA;out vec4 o;uniform vec3 uCol;void main(){o=vec4(uCol*vA,0.);}`;
function prog(gl, v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f]
  ]) {
    const h = gl.createShader(t);
    gl.shaderSource(h, s);
    gl.compileShader(h);
    if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h));
    gl.attachShader(p, h);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {},
    n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const a = gl.getActiveUniform(p, i);
    u[a.name] = gl.getUniformLocation(p, a.name);
  }
  return { p, u };
}
const persp = (fov, asp, n, f) => {
  const k = 1 / Math.tan(fov / 2);
  return new Float32Array([k / asp, 0, 0, 0, 0, k, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
};
function look(e, c, yaw) {
  // yaw esplicito: la vista resta stabile anche a picco
  let fx = c[0] - e[0],
    fy = c[1] - e[1],
    fz = c[2] - e[2];
  const L = Math.hypot(fx, fy, fz);
  fx /= L;
  fy /= L;
  fz /= L;
  const R = [Math.cos(yaw), 0, -Math.sin(yaw)],
    U = [R[1] * fz - R[2] * fy, R[2] * fx - R[0] * fz, R[0] * fy - R[1] * fx],
    dot = v => v[0] * e[0] + v[1] * e[1] + v[2] * e[2];
  return new Float32Array([
    R[0],
    U[0],
    -fx,
    0,
    R[1],
    U[1],
    -fy,
    0,
    R[2],
    U[2],
    -fz,
    0,
    -dot(R),
    -dot(U),
    fx * e[0] + fy * e[1] + fz * e[2],
    1
  ]);
}
const mul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++) {
      let s = 0;
      for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = s;
    }
  return o;
};
const cvs = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

class Board3D {
  constructor(over, opt) {
    this.opt = opt || {};
    this.cv = over;
    this.g = over.getContext('2d');
    this.glc = document.createElement('canvas');
    this.glc.className = 'gl';
    this.glc.setAttribute('aria-hidden', 'true');
    const gl = (this.gl = this.glc.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('webgl2');
    if (over.parentNode && !this.opt.off) over.parentNode.insertBefore(this.glc, over);
    this.rise = 1;
    this.view = { yaw: 0, pitch: this.opt.pitch || PITCH, zoom: 1, px: 0, py: 0 };
    this.goal = { ...this.view };
    this.pad = [10, 10, 10, 10];
    this.dayBg = hex(this.opt.bg || '#e8ebe9');
    this.nightBg = hex(this.opt.nbg || '#0a2027');
    this.glc.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      this.lost = true;
    });
    this.glc.addEventListener('webglcontextrestored', () => {
      this.lost = false;
      this.init();
      if (this.m) this.bake();
    });
    this.init();
  }
  init() {
    const gl = this.gl;
    this.P = prog(gl, VS, FS);
    this.Q = prog(gl, VS2, FS2);
    const vao = (stride, at) => {
        const v = gl.createVertexArray(),
          b = gl.createBuffer();
        gl.bindVertexArray(v);
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        at.forEach(([l, n, o]) => {
          gl.enableVertexAttribArray(l);
          gl.vertexAttribPointer(l, n, gl.FLOAT, false, stride * 4, o * 4);
        });
        return { v, b, n: 0 };
      },
      A = [
        [0, 3, 0],
        [1, 3, 3],
        [2, 3, 6],
        [3, 1, 9]
      ];
    this.stat = vao(10, A);
    this.glass = vao(10, A);
    this.floor = vao(10, A);
    this.ground = vao(10, A);
    this.dyn = vao(10, A);
    this.vol = vao(4, [
      [0, 3, 0],
      [1, 1, 3]
    ]);
    this.dg = new Geo(120000);
    const tex = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [a, b] of [
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
        [gl.TEXTURE_MAG_FILTER, gl.LINEAR]
      ])
        gl.texParameteri(gl.TEXTURE_2D, a, b);
      return t;
    };
    this.tF = tex();
    this.tL = tex();
    this.tD = tex();
    this.tS = tex();
    this.lkey = this.dkey = null;
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  }
  fill(o, geo, usage) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, o.b);
    gl.bufferData(gl.ARRAY_BUFFER, geo.a.subarray(0, geo.n), usage || gl.STATIC_DRAW);
    o.n = geo.n / 10;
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
    this.cats = null;
    this.head = {};
    this.doors = {};
    if (this.gl && !this.lost) this.bake();
  }
  bake() {
    const { gl, m } = this,
      W = m.W,
      H = m.H,
      S = new Geo(200000),
      G = new Geo(2000),
      F = new Geo(100),
      B = new Geo(100);
    this.lkey = this.dkey = null;
    const wall = i => i >= 0 && i < m.N && m.ch[i] === '#';
    for (let i = 0; i < m.N; i++) {
      const c = m.ch[i],
        x = i % W,
        z = (i / W) | 0;
      if (c === '#') {
        const f =
          (x && wall(i - 1) ? 'w' : '') +
          (x < W - 1 && wall(i + 1) ? 'e' : '') +
          (z && wall(i - W) ? 'n' : '') +
          (z < H - 1 && wall(i + W) ? 's' : '');
        S.box(x, -0.22, z, 1, WALL + 0.22, 1, C.wall, 0, C.cap, f);
      } else if (c !== ' ') {
        if (!x || !z || x === W - 1 || z === H - 1) S.box(x, -0.22, z, 1, 0.205, 1, C.wall, 0, C.wall); // appena sotto il pavimento: alla stessa altezza sfarfallano
        if ('SRTCOBPK'.includes(c)) furniture(S, c, x, z, m);
        else if (c === '$') S.box(x + 0.2, 0, z + 0.2, 0.6, 0.42, 0.6, C.white, 0.03, C.white);
        else if (c === 'G') {
          const [n, e, s, w] = PCR.panes(m, i);
          if (n || s) {
            const a = z + (n ? 0 : 0.5),
              l = (n ? 0.5 : 0) + (s ? 0.5 : 0);
            G.box(x + 0.46, 0.04, a, 0.08, WALL - 0.06, l, C.g1);
            S.box(x + 0.44, 0, a, 0.12, 0.04, l, C.ink);
            S.box(x + 0.44, WALL - 0.03, a, 0.12, 0.03, l, C.cap);
          }
          if (e || w) {
            const a = x + (w ? 0 : 0.5),
              l = (w ? 0.5 : 0) + (e ? 0.5 : 0);
            G.box(a, 0.04, z + 0.46, l, WALL - 0.06, 0.08, C.g1);
            S.box(a, 0, z + 0.44, l, 0.04, 0.12, C.ink);
            S.box(a, WALL - 0.03, z + 0.44, l, 0.03, 0.12, C.cap);
          }
        }
        if (c === '+' || c === 'E') {
          const hz = this.horiz(i);
          /* architrave sottile */ if (hz) S.box(x, WALL - 0.05, z + 0.42, 1, 0.05, 0.16, C.cap);
          else S.box(x + 0.42, WALL - 0.05, z, 0.16, 0.05, 1, C.cap);
        }
      }
    }
    for (let z = 0; z < H; z++)
      for (let x = 0; x < W;) {
        if (m.ch[z * W + x] === ' ') {
          x++;
          continue;
        }
        let e = x;
        while (e < W && m.ch[z * W + e] !== ' ') e++;
        F.quad(
          [
            [x, 0, z],
            [x, 0, z + 1],
            [e, 0, z + 1],
            [e, 0, z]
          ],
          [0, 1, 0],
          C.white
        );
        x = e;
      }
    B.quad(
      [
        [-60, -0.23, -60],
        [-60, -0.23, H + 60],
        [W + 60, -0.23, H + 60],
        [W + 60, -0.23, -60]
      ],
      [0, 1, 0],
      C.white
    );
    this.fill(this.stat, S);
    this.fill(this.glass, G);
    this.fill(this.floor, F);
    this.fill(this.ground, B);
    // pavimento: toni piatti, giunti appena accennati
    const K = 40,
      f = cvs(W * K, H * K),
      q = f.getContext('2d'),
      tone = { '.': '#dfe3e2', ',': '#e6dfd2', ':': '#e6eaea', _: '#d3dad9' },
      ln = { '.': '#d2d7d6', ',': '#d9d1c1', ':': '#d6dcdc', _: '#cad1d0' };
    for (let i = 0; i < m.N; i++) {
      if (m.ch[i] === ' ') continue;
      const c = this.floorOf[i],
        x = (i % W) * K,
        y = ((i / W) | 0) * K,
        X = i % W,
        Y = (i / W) | 0;
      q.fillStyle = tone[c];
      q.fillRect(x, y, K, K);
      q.fillStyle = ln[c];
      if (c === ',') {
        for (let k = 0; k < 4; k++) {
          q.fillRect(x, y + (k * K) / 4, K, 1);
          if ((X * 5 + Y * 3 + k * 7) % 4 === 0) q.fillRect(x + ((X * 11 + k * 13) % K), y + (k * K) / 4, 1, K / 4);
        }
      } else if (c === ':') {
        q.fillRect(x, y, K, 1.5);
        q.fillRect(x, y, 1.5, K);
        q.fillRect(x + K / 2, y, 1.5, K);
        q.fillRect(x, y + K / 2, K, 1.5);
      } else if (c === '.') {
        if (!(X % 3)) q.fillRect(x, y, 1.5, K);
        if (!(Y % 3)) q.fillRect(x, y, K, 1.5);
      }
    }
    this.up(this.tF, f, true);
    // ombra del sole e occlusione, calcolate sulla pianta
    const R = 10,
      w = W * R,
      h = H * R,
      hm = new Float32Array(w * h),
      sh = new Float32Array(w * h),
      HT = { '#': WALL, S: WALL, R: WALL, K: 0.4, T: 0.3, C: 0.34, O: 0.3, B: 0.3, P: 0.34, $: 0.42 },
      INS = { P: 3, $: 2 };
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = ((y / R) | 0) * W + ((x / R) | 0),
          c = m.ch[i];
        if (c === '+' || c === 'E') {
          // l'anta chiusa fa ombra anche lei
          const X = i % W,
            flat = X > 0 && X < W - 1 && m.solid[i - 1] && m.solid[i + 1],
            q = (flat ? y : x) % R;
          if (q === 4 || q === 5) hm[y * w + x] = WALL;
          continue;
        }
        const t = HT[c] || 0,
          e = INS[c] || 0;
        if (t && (!e || (x % R >= e && x % R < R - e && y % R >= e && y % R < R - e))) hm[y * w + x] = t;
      }
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let s = 1; s < 8; s++) {
          const t = s * 0.1,
            X = Math.round(x - t * 0.66 * R),
            Y = Math.round(y - t * 0.5 * R);
          if (X < 0 || Y < 0) break;
          if (hm[Y * w + X] > t) {
            sh[y * w + x] = 1;
            break;
          }
        }
    const blur = (a, r) => {
      const b = new Float32Array(a.length);
      for (const [dx, dy] of [
        [1, 0],
        [0, 1]
      ]) {
        b.set(a);
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++) {
            let s = 0,
              n = 0;
            for (let k = -r; k <= r; k++) {
              const X = x + dx * k,
                Y = y + dy * k;
              if (X >= 0 && Y >= 0 && X < w && Y < h) {
                s += b[Y * w + X];
                n++;
              }
            }
            a[y * w + x] = s / n;
          }
      }
      return a;
    };
    blur(sh, 1);
    const ao = blur(
        blur(
          hm.map(v => (v ? 0.55 + v * 0.6 : 0)),
          3
        ),
        2
      ),
      px = new Uint8Array(w * h * 4),
      mk = blur(
        blur(
          Float32Array.from({ length: w * h }, (_, i) => (m.ch[((i / w / R) | 0) * W + (((i % w) / R) | 0)] === ' ' ? 0 : 1)),
          5
        ),
        4
      );
    for (let i = 0; i < w * h; i++) {
      px[i * 4] = sh[i] * 255;
      px[i * 4 + 1] = Math.min(255, ao[i] * 255);
      px[i * 4 + 2] = mk[i] * 255;
      px[i * 4 + 3] = 255;
    }
    gl.bindTexture(gl.TEXTURE_2D, this.tS);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    this.lc = cvs(W * 32, H * 32);
    this.lx = this.lc.getContext('2d');
    this.dc = cvs(W * 40, H * 40);
    this.dx = this.dc.getContext('2d');
  }
  up(t, c, mip) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    if (mip) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
  }
  horiz(i) {
    const m = this.m,
      W = m.W,
      x = i % W;
    return x > 0 && x < W - 1 && m.solid[i - 1] && m.solid[i + 1];
  }
  resize(w, h, pad) {
    const d = (this.dpr = Math.min(this.opt.dpr || 2, window.devicePixelRatio || 1));
    this.w = w;
    this.h = h;
    if (pad) this.pad = pad;
    for (const c of [this.cv, this.glc]) {
      c.width = Math.round(w * d);
      c.height = Math.round(h * d);
      c.style.width = w + 'px';
      c.style.height = h + 'px';
    }
    this.layers = true;
    this.camera();
  }
  camera() {
    const { m, w, h, view: v } = this,
      D = Math.max(m.W, m.H * 1.35) * 4.2,
      cx = m.W / 2,
      cz = m.H / 2,
      eye = [cx + Math.sin(v.yaw) * Math.cos(v.pitch) * D, Math.sin(v.pitch) * D, cz + Math.cos(v.yaw) * Math.cos(v.pitch) * D];
    this.eye = eye;
    const vp = mul(persp(FOV, 1, D * 0.3, D * 3), look(eye, [cx, 0, cz], v.yaw));
    let a = 1e9,
      b = -1e9,
      c = 1e9,
      d = -1e9;
    for (const X of [0, m.W])
      for (const Z of [0, m.H])
        for (const Y of [-0.22, WALL]) {
          const q = vp[3] * X + vp[7] * Y + vp[11] * Z + vp[15],
            sx = (vp[0] * X + vp[4] * Y + vp[8] * Z + vp[12]) / q,
            sy = (vp[1] * X + vp[5] * Y + vp[9] * Z + vp[13]) / q;
          a = Math.min(a, sx);
          b = Math.max(b, sx);
          c = Math.min(c, sy);
          d = Math.max(d, sy);
        }
    const [pt, pr, pb, pl] = this.pad,
      aw = Math.max(40, w - pl - pr),
      ah = Math.max(40, h - pt - pb),
      s = Math.min(aw / (b - a), ah / (d - c)) * v.zoom;
    this.mid = [pl + aw / 2, pt + ah / 2];
    this.span = [(b - a) * s, (d - c) * s];
    const tx = ((this.mid[0] + v.px) / w) * 2 - 1,
      ty = 1 - ((this.mid[1] + v.py) / h) * 2,
      kx = (s * 2) / w,
      ky = (s * 2) / h;
    this.VP = mul(new Float32Array([kx, 0, 0, 0, 0, ky, 0, 0, 0, 0, 1, 0, tx - ((a + b) / 2) * kx, ty - ((c + d) / 2) * ky, 0, 1]), vp);
    const A = this.proj(cx, 0, cz),
      B = this.proj(cx + 1, 0, cz),
      E = this.proj(cx, 0, cz + 1);
    this.T = Math.max(Math.hypot(B[0] - A[0], B[1] - A[1]), Math.hypot(E[0] - A[0], E[1] - A[1]));
  }
  /* comandi della vista: ruota, inclina, ingrandisci attorno a un punto, trascina */
  orbit(dyaw, dpitch) {
    const g = this.goal;
    g.yaw += dyaw;
    g.pitch = Math.min(1.553, Math.max(0.56, g.pitch + dpitch));
  }
  zoomAt(k, x, y) {
    const g = this.goal,
      z = Math.min(5, Math.max(0.7, g.zoom * k)),
      f = z / g.zoom,
      m = this.mid || [this.w / 2, this.h / 2];
    if (x === undefined) {
      x = m[0];
      y = m[1];
    }
    g.px = x - m[0] - (x - m[0] - g.px) * f;
    g.py = y - m[1] - (y - m[1] - g.py) * f;
    g.zoom = z;
    this.leash();
  }
  pan(dx, dy) {
    this.goal.px += dx;
    this.goal.py += dy;
    this.leash();
  }
  leash() {
    const g = this.goal,
      s = this.span || [this.w, this.h],
      k = g.zoom / this.view.zoom,
      X = s[0] * k * 0.5,
      Y = s[1] * k * 0.5;
    g.px = Math.min(X, Math.max(-X, g.px));
    g.py = Math.min(Y, Math.max(-Y, g.py));
  }
  home(o) {
    const y = Math.round(this.goal.yaw / TAU) * TAU;
    this.goal = { yaw: y, pitch: this.opt.pitch || PITCH, zoom: 1, px: 0, py: 0, ...o };
  }
  /* porta un punto della pianta al centro dello spazio libero, e poi rimette tutto com'era */
  focus(x, y, z) {
    const v = this.view,
      p = this.proj(x, 0.4, y),
      k = Math.max(z, v.zoom) / v.zoom;
    this.kept = { ...this.goal };
    this.goal.zoom = v.zoom * k;
    this.goal.px = -(p[0] - this.mid[0] - v.px) * k;
    this.goal.py = -(p[1] - this.mid[1] - v.py) * k;
  }
  unfocus() {
    if (this.kept) this.goal = this.kept;
    this.kept = null;
  }
  get moved() {
    const g = this.goal;
    return Math.abs(Math.sin(g.yaw / 2)) > 0.01 || Math.abs(g.pitch - (this.opt.pitch || PITCH)) > 0.01 || g.zoom !== 1 || g.px || g.py;
  }
  ease(k) {
    const v = this.view,
      g = this.goal;
    let d = 0;
    for (const q in g) {
      const e = (g[q] - v[q]) * k;
      v[q] += e;
      d += Math.abs(e);
    }
    if (d > 1e-5) this.camera();
  }
  proj(x, y, z) {
    const v = this.VP,
      q = v[3] * x + v[7] * y + v[11] * z + v[15];
    return [
      (((v[0] * x + v[4] * y + v[8] * z + v[12]) / q + 1) / 2) * this.w,
      ((1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / q) / 2) * this.h
    ];
  }
  pos(px, py) {
    // inverso sul piano del pavimento: sistema lineare 2×2
    const v = this.VP,
      X = (px / this.w) * 2 - 1,
      Y = 1 - (py / this.h) * 2,
      a = v[0] - X * v[3],
      b = v[8] - X * v[11],
      c = v[1] - Y * v[3],
      d = v[9] - Y * v[11],
      e = X * v[15] - v[12],
      f = Y * v[15] - v[13],
      D = a * d - b * c;
    return [(e * d - b * f) / D, (a * f - e * c) / D];
  }
  cell(px, py) {
    const [x, y] = this.pos(px, py),
      X = Math.floor(x),
      Y = Math.floor(y);
    return X < 0 || Y < 0 || X >= this.m.W || Y >= this.m.H ? -1 : Y * this.m.W + X;
  }
  coverage(d) {
    return PCR.Board.prototype.coverage.call(this, d);
  }
  mount(d) {
    const m = this.m,
      W = m.W,
      c = d.c,
      x = (c % W) + 0.5,
      z = ((c / W) | 0) + 0.5;
    if (isTrip(d.k)) return [x, z];
    for (const [a, dx, dz] of [
      [-W, 0, -1],
      [-1, -1, 0],
      [1, 1, 0],
      [W, 0, 1]
    ])
      if (m.ch[c + a] === '#') return [x + dx * 0.3, z + dz * 0.3];
    return [x, z];
  }
  lights(st) {
    const devs = st.devs || [],
      key =
        (devs.some(d => d.k === 'ptz') || (st.ghost && st.ghost.k === 'ptz') || (st.hint && st.hint.k === 'ptz')
          ? Math.round((st.phase || 0) * 40)
          : 0) + JSON.stringify([devs, st.ghost, st.hint, st.cut, (st.night || 0) > 0.5]);
    if (key === this.lkey) return;
    this.lkey = key;
    const g = this.lx,
      K = 32,
      m = this.m;
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000';
    g.fillRect(0, 0, this.lc.width, this.lc.height);
    g.globalCompositeOperation = 'lighter';
    this.polys = [];
    const cone = (d, ch, k) => {
      if (isTrip(d.k)) return;
      const p = PCR.conePoly(m, d, st.phase || 0),
        x = ((d.c % m.W) + 0.5) * K,
        y = (((d.c / m.W) | 0) + 0.5) * K,
        R = KIND[d.k].range * K,
        q = g.createRadialGradient(x, y, 0, x, y, R),
        col = v => (ch ? `rgb(0,${(v * k) | 0},0)` : `rgb(${(v * k) | 0},0,0)`);
      q.addColorStop(0, col(235));
      q.addColorStop(0.35, col(175));
      q.addColorStop(0.88, col(82));
      q.addColorStop(1, col(56));
      g.fillStyle = q;
      g.beginPath();
      p.forEach(([a, b], i) => (i ? g.lineTo(a * K, b * K) : g.moveTo(a * K, b * K)));
      g.closePath();
      g.fill();
      if (!ch) this.polys.push([d, PCR.conePoly(m, d, st.phase || 0, false)]); // il velo di luce ignora i vani delle porte: niente pieghe
    };
    devs.forEach((d, i) => {
      if (i !== st.cut) cone(d, 0, 1);
    });
    if (st.ghost) cone(st.ghost, 1, 0.9);
    if (st.hint) cone(st.hint, 1, 0.7);
    this.up(this.tL, this.lc);
  }
  decals(st) {
    const n = (st.night || 0) > 0.5,
      m = this.m,
      key =
        JSON.stringify([
          st.plan,
          n,
          st.loop && st.loop.length,
          st.trail && [st.trail.length, st.trail[0], st.trail[st.trail.length >> 1], st.trailDash],
          !!st.trailMarks,
          st.spots,
          !!st.reach,
          st.plan && (st.devs || []).filter(d => isTrip(d.k)),
          st.plan && st.ghost && isTrip(st.ghost.k) && st.ghost
        ]) + (st.cov ? st.cov.reduce((a, v) => a + v, 0) : '');
    if (key === this.dkey) return;
    this.dkey = key;
    const g = this.dx,
      K = 40;
    g.clearRect(0, 0, this.dc.width, this.dc.height);
    g.lineCap = g.lineJoin = 'round';
    const X = c => ((c % m.W) + 0.5) * K,
      Y = c => (((c / m.W) | 0) + 0.5) * K;
    if (st.plan && !n) {
      g.strokeStyle = 'rgba(60,72,74,.30)';
      g.lineWidth = 1.4;
      g.beginPath();
      for (let i = 0; i < m.N; i++)
        if (m.ban[i]) {
          const x = (i % m.W) * K,
            y = ((i / m.W) | 0) * K;
          g.moveTo(x, y + K);
          g.lineTo(x + K, y);
          g.moveTo(x, y + K / 2);
          g.lineTo(x + K / 2, y);
          g.moveTo(x + K / 2, y + K);
          g.lineTo(x + K, y + K / 2);
        }
      g.stroke();
    }
    if (st.cov && !n) {
      g.fillStyle = 'rgba(23,25,26,.82)';
      for (let i = 0; i < m.N; i++)
        if (st.cov[i] > 0.5 && !m.solid[i] && m.ch[i] !== '+' && m.ch[i] !== 'E') {
          g.beginPath();
          g.arc(X(i), Y(i), K * Math.min(0.17, 0.03 + st.cov[i] * 0.0055), 0, TAU);
          g.fill();
        }
    }
    if (st.plan && !n) {
      g.fillStyle = 'rgba(21,87,255,.9)';
      for (const d of [...(st.devs || []), ...(st.ghost ? [st.ghost] : [])])
        for (const c of PC.trips(m, d)) {
          if (m.ch[c] === '+' || m.ch[c] === 'E') continue;
          g.fillRect(X(c) - 4, Y(c) - 4, 8, 8);
        }
    }
    if (st.reach)
      for (let i = 0; i < m.N; i++) {
        if (m.solid[i]) continue;
        const v = st.reach[i];
        if (v >= 100) continue;
        g.fillStyle = `rgba(255,255,255,${0.5 * (1 - v / 100) + 0.04})`;
        g.fillRect(X(i) - K / 2, Y(i) - K / 2, K, K);
      }
    if (st.loop && st.loop.length && st.plan && !n) {
      g.fillStyle = 'rgba(23,25,26,.72)';
      st.loop.forEach((c, i) => {
        if (i % 2) return;
        const nx = st.loop[(i + 1) % st.loop.length];
        g.save();
        g.translate(X(c), Y(c));
        g.rotate(Math.atan2(Y(nx) - Y(c), X(nx) - X(c)));
        const s = i % 4 ? 1 : -1,
          r = K * 0.068;
        g.translate(0, s * K * 0.1);
        g.beginPath();
        g.ellipse(-r * 0.5, 0, r * 1.1, r, 0, 0, TAU);
        g.fill();
        for (const q of [-1, 0, 1]) {
          g.beginPath();
          g.arc(r * 1.2, q * r * 0.95, r * 0.4, 0, TAU);
          g.fill();
        }
        g.restore();
      });
    }
    if (st.trail && st.trail.length > 1) {
      const line = (col, w, dash) => {
        g.strokeStyle = col;
        g.lineWidth = w;
        g.setLineDash(dash || []);
        g.beginPath();
        const p = st.trail;
        g.moveTo(p[0][0] * K, p[0][1] * K);
        for (let i = 1; i < p.length - 1; i++)
          g.quadraticCurveTo(p[i][0] * K, p[i][1] * K, ((p[i][0] + p[i + 1][0]) / 2) * K, ((p[i][1] + p[i + 1][1]) / 2) * K);
        g.lineTo(p[p.length - 1][0] * K, p[p.length - 1][1] * K);
        g.stroke();
        g.setLineDash([]);
      };
      if (!st.trailDash) line(n ? 'rgba(5,20,25,.75)' : 'rgba(255,255,255,.9)', K * 0.2);
      line(n ? '#fff' : '#1557ff', K * 0.085, st.trailDash ? [1, K * 0.2] : null);
      if (st.trailMarks)
        for (const k of st.trailMarks) {
          g.fillStyle = n ? '#fff' : '#1557ff';
          g.strokeStyle = n ? '#0a2027' : '#fff';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(k[0] * K, k[1] * K, K * (0.07 + Math.min(0.2, k[2] * 0.009)), 0, TAU);
          g.fill();
          g.stroke();
        }
    }
    if (st.spots) {
      g.strokeStyle = '#1557ff';
      g.lineWidth = 3;
      for (const c of st.spots) {
        g.beginPath();
        g.arc(X(c), Y(c), K * 0.3, 0, TAU);
        g.stroke();
      }
    }
    this.up(this.tD, this.dc, true);
  }
  heading(id, o) {
    const h = this.head[id] || (this.head[id] = { x: o.x, y: o.y, a: 0, t: 0 }),
      dx = o.x - h.x,
      dy = o.y - h.y,
      d = Math.hypot(dx, dy);
    if (d > 1.5) {
      h.x = o.x;
      h.y = o.y;
    } else if (d > 0.015) {
      h.t = Math.atan2(dx, dy);
      h.x = o.x;
      h.y = o.y;
    }
    let e = (h.t - h.a) % TAU;
    if (e > Math.PI) e -= TAU;
    if (e < -Math.PI) e += TAU;
    h.a += e * 0.22;
    return h.a;
  }
  draw(st) {
    const { gl, m } = this;
    if (this.lost || !this.w) return;
    const t = st.t || 0,
      n = st.night || 0;
    this.ease(st.still ? 1 : 1 - Math.exp(-Math.min(0.1, Math.max(0, t - (this.lastT || t))) * 11));
    this.lastT = t;
    this.lights(st);
    this.decals(st);
    // geometria viva: porte, bottino, dispositivi, personaggi
    const g = this.dg.reset(),
      near = (o, i) => o && Math.abs(o.x - (i % m.W) - 0.5) < 1 && Math.abs(o.y - ((i / m.W) | 0) - 0.5) < 1;
    for (let i = 0; i < m.N; i++) {
      const c = m.ch[i];
      if (c === '+' || c === 'E') {
        const open = near(st.thief, i) || near(st.cat, i) ? 1 : 0,
          k = (this.doors[i] = (this.doors[i] || 0) + (open - (this.doors[i] || 0)) * 0.16),
          hz = this.horiz(i);
        g.push();
        if (hz) g.move((i % m.W) + 0.03, 0, ((i / m.W) | 0) + 0.5).ry(k * 1.45);
        else g.move((i % m.W) + 0.5, 0, ((i / m.W) | 0) + 0.03).ry(-Math.PI / 2 + k * 1.45);
        g.mat = 0.5;
        g.box(0, 0, -0.035, 0.94, WALL - 0.06, 0.07, C.yel, 0, C.yel);
        g.mat = 0;
        g.ball(0.82, 0.34, 0.06, 0.03, 0.03, 0.03, C.ink, 8);
        g.ball(0.82, 0.34, -0.06, 0.03, 0.03, 0.03, C.ink, 8);
        g.pop();
      }
    }
    for (const l of m.loots)
      if (st.taken !== l) {
        g.push()
          .move((l % m.W) + 0.5, 0.72 + Math.sin(t * 1.7) * 0.03, ((l / m.W) | 0) + 0.5)
          .ry(Math.sin(t * 0.7) * 0.5);
        g.mat = 0.45;
        (LOOT[lootOf[this.theme]] || LOOT.gem)(g);
        g.mat = 0;
        g.pop();
      }
    this.ranges = [];
    const dv = (d, i) => {
      const v0 = g.n / 10,
        [x, z] = this.mount(d),
        off = i >= 0 && i === st.cut;
      g.push();
      const born = this.born && this.born.d === d ? Math.min(1, (t - this.born.t) * 4) : 1,
        drop = born < 1 ? (1 - born) * (1 - born) * 0.8 : 0;
      g.move(x, drop, z);
      if (d.k === 'contact') {
        const hz = this.horiz(d.c);
        g.mat = off ? 0 : 0.3;
        if (!hz) g.ry(Math.PI / 2);
        g.scale(1.3, 1, 1.3);
        g.box(-0.17, WALL, -0.07, 0.15, 0.1, 0.14, off ? C.g3 : C.yel, 0.02);
        g.box(0.02, WALL, -0.07, 0.15, 0.1, 0.14, C.white, 0.02);
        g.mat = 0;
      } else if (isTrip(d.k)) tripwire(g, d, PC.trips(m, d).length, off, t);
      else device(g, d, dirAt(d, st.phase || 0), off, t);
      g.pop();
      if (i >= 0) this.ranges[i] = [v0, g.n / 10];
    };
    (st.devs || []).forEach(dv);
    if (st.ghost) dv(st.ghost, -1);
    if (st.hint) dv(st.hint, -1);
    if (st.thief) {
      g.push().move(st.thief.x, 0, st.thief.y).ry(this.heading('t', st.thief));
      thief(g, { ...st.thief, t });
      g.pop();
    }
    if (st.cat) {
      g.push().move(st.cat.x, 0, st.cat.y).ry(this.heading('c', st.cat));
      cat(g, { ...st.cat, t });
      g.pop();
    }
    this.fill(this.dyn, g, gl.DYNAMIC_DRAW);
    const bg = this.dayBg.map((v, i) => v + (this.nightBg[i] - v) * n),
      u = this.P.u;
    gl.viewport(0, 0, this.glc.width, this.glc.height);
    gl.clearColor(bg[0], bg[1], bg[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.useProgram(this.P.p);
    gl.uniformMatrix4fv(u.uVP, false, this.VP);
    gl.uniform2f(u.uSize, m.W, m.H);
    gl.uniform3fv(u.uEye, this.eye);
    gl.uniform3fv(u.uBg, bg);
    gl.uniform1f(u.uNight, n);
    gl.uniform1f(u.uAlpha, 1);
    gl.uniform2f(u.uFeed, 0, 0);
    [
      [this.tF, 'uTex'],
      [this.tL, 'uLight'],
      [this.tD, 'uDecal'],
      [this.tS, 'uShade']
    ].forEach(([x, s], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.uniform1i(u[s], i);
    });
    gl.activeTexture(gl.TEXTURE0);
    const run = (o, f, rise) => {
      if (!o.n) return;
      gl.uniform1f(u.uFloor, f);
      gl.uniform1f(u.uRise, rise);
      gl.bindVertexArray(o.v);
      gl.drawArrays(gl.TRIANGLES, 0, o.n);
    };
    run(this.ground, 2, 9);
    run(this.floor, 1, 9);
    run(this.stat, 0, this.rise >= 1 ? 9 : this.rise);
    run(this.dyn, 0, this.rise >= 1 ? 9 : this.rise);
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    if (n > 0.05 && this.polys) {
      // fasci di luce nell'aria
      const v = [];
      for (const [d, p] of this.polys) {
        if (d.k === 'pir') continue;
        const [x, z] = this.mount(d);
        for (let i = 1; i < p.length - 1; i++)
          v.push(x, 0.62, z, 0.11, p[i][0], 0.02, p[i][1], 0.012, p[i + 1][0], 0.02, p[i + 1][1], 0.012);
      }
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.Q.p);
      gl.uniformMatrix4fv(this.Q.u.uVP, false, this.VP);
      gl.uniform3f(this.Q.u.uCol, 0.8 * n, 0.97 * n, n);
      gl.bindVertexArray(this.vol.v);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.vol.b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(v), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, v.length / 4);
      gl.useProgram(this.P.p);
    }
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(u.uAlpha, 0.3);
    run(this.glass, 0, this.rise >= 1 ? 9 : this.rise);
    gl.depthMask(true);
    if (st.feed && this.rise >= 1) this.feed(st, run, bg, t);
    gl.bindVertexArray(null);
    this.over(st, t, n);
  }
  /* la stessa scena, vista dall'obiettivo di un dispositivo, in un riquadro della tela */
  feed(st, run, bg, t) {
    const { gl } = this,
      { i, x, y, w, h } = st.feed,
      d = st.devs[i],
      k = this.dpr,
      u = this.P.u;
    if (!d || isTrip(d.k) || d.k === 'pir') return;
    const [ex, ez] = this.mount(d),
      a = rad(dirAt(d, st.phase || 0)),
      ph = d.k === 'wide' ? 0.46 : 0.3,
      e = [ex, 0.7, ez],
      asp = w / h,
      hf = rad(Math.min(96, KIND[d.k].fov * 1.02)),
      vf = 2 * Math.atan(Math.tan(hf / 2) / asp);
    const X = Math.round(x * k),
      Y = Math.round(this.glc.height - (y + h) * k),
      W = Math.round(w * k),
      H = Math.round(h * k),
      vp = (this.fVP = mul(
        persp(vf, asp, 0.06, 60),
        look(e, [ex + Math.cos(a) * Math.cos(ph), 0.7 - Math.sin(ph), ez + Math.sin(a) * Math.cos(ph)], -Math.PI / 2 - a)
      ));
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(X, Y, W, H);
    gl.viewport(X, Y, W, H);
    gl.clearColor(0.03, 0.035, 0.035, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(u.uAlpha, 1);
    gl.uniformMatrix4fv(u.uVP, false, vp);
    gl.uniform3fv(u.uEye, e);
    gl.uniform2f(u.uFeed, 1, ((t * 24) | 0) % 97);
    run(this.floor, 1, 9);
    run(this.stat, 0, 9);
    gl.uniform1f(u.uFloor, 0);
    gl.bindVertexArray(this.dyn.v);
    const [p, q] = this.ranges[i] || [0, 0];
    if (p) gl.drawArrays(gl.TRIANGLES, 0, p);
    if (this.dyn.n > q) gl.drawArrays(gl.TRIANGLES, q, this.dyn.n - q);
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, this.glc.width, this.glc.height);
  }
  feedPoint(x, y, z, w, h) {
    const v = this.fVP;
    if (!v) return null;
    const q = v[3] * x + v[7] * y + v[11] * z + v[15];
    if (q < 0.1) return null;
    return [(((v[0] * x + v[4] * y + v[8] * z + v[12]) / q + 1) / 2) * w, ((1 - (v[1] * x + v[5] * y + v[9] * z + v[13]) / q) / 2) * h, q];
  }
  over(st, t, n) {
    // strato piatto: numeri, ingressi, selezione
    const g = this.g,
      m = this.m,
      d = this.dpr,
      T = this.T,
      ink = '#17191a';
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, this.w, this.h);
    g.lineJoin = g.lineCap = 'round';
    if (st.bare) return;
    g.globalAlpha = Math.min(1, Math.max(0, this.rise * 2 - 1));
    if (this.rise >= 0.6)
      for (const [j, e] of m.entries.entries()) {
        const x = e % m.W,
          z = (e / m.W) | 0,
          dx = x === 0 ? -1 : x === m.W - 1 ? 1 : 0,
          dz = dx ? 0 : z === 0 ? -1 : 1,
          k = st.pick ? 0.15 * Math.sin(t * 6) : 0,
          a = this.proj(x + 0.5 + dx * (0.85 + k), 0, z + 0.5 + dz * (dz < 0 ? 1.05 + k : 0.85 + k)),
          b = this.proj(x + 0.5, 0, z + 0.5),
          an = Math.atan2(b[1] - a[1], b[0] - a[0]),
          s = Math.max(6, T * (st.pick ? 0.3 : 0.19));
        g.save();
        g.translate(a[0], a[1]);
        g.rotate(an);
        g.fillStyle = n > 0.5 ? '#fff' : '#1557ff';
        g.beginPath();
        g.moveTo(s, 0);
        g.lineTo(-s * 0.7, -s * 0.85);
        g.lineTo(-s * 0.7, s * 0.85);
        g.closePath();
        g.lineWidth = s * 0.35;
        g.strokeStyle = g.fillStyle;
        g.stroke();
        g.fill();
        g.restore();
        if (st.pick) {
          // il tasto da premere, appena fuori dalla freccia
          const c = this.proj(x + 0.5 + dx * 1.75, 0, z + 0.5 + dz * 1.75);
          g.font = `700 ${Math.max(17, T * 0.6)}px "Barlow Condensed",sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillStyle = '#fff';
          g.fillText(j + 1, c[0], c[1]);
        }
      }
    const ring = (x, z, r, col, w) => {
      g.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = (i / 32) * TAU,
          p = this.proj(x + Math.cos(a) * r, 0.02, z + Math.sin(a) * r);
        i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
      }
      g.strokeStyle = col;
      g.lineWidth = w;
      g.stroke();
    };
    const devs = st.devs || [];
    if (st.sel >= 0 && devs[st.sel]) {
      const [x, z] = this.mount(devs[st.sel]),
        p = this.proj(x, isTrip(devs[st.sel].k) && devs[st.sel].k !== 'contact' ? 0.2 : 0.62, z),
        r = Math.max(15, T * 0.56);
      g.beginPath();
      g.arc(p[0], p[1], r, 0, TAU);
      g.strokeStyle = '#fff';
      g.lineWidth = 5.5;
      g.stroke();
      g.strokeStyle = '#1557ff';
      g.lineWidth = 2.8;
      g.stroke();
    }
    if (st.grip) {
      // maniglia: linea sottile e pallino, per girare il dispositivo scelto
      const [x, z] = this.mount(devs[st.sel]),
        a = this.proj(x, 0.62, z),
        b = this.proj(st.grip[0], 0.03, st.grip[1]),
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
        r = Math.max(15, T * 0.56);
      for (const [col, w, q] of [
        ['#fff', 5.5, 10],
        ['#1557ff', 2.8, 8]
      ]) {
        g.strokeStyle = g.fillStyle = col;
        g.lineWidth = w;
        if (l > r) {
          g.beginPath();
          g.moveTo(a[0] + ((b[0] - a[0]) / l) * r, a[1] + ((b[1] - a[1]) / l) * r);
          g.lineTo(b[0], b[1]);
          g.stroke();
        }
        g.beginPath();
        g.arc(b[0], b[1], q, 0, TAU);
        g.fill();
      }
    }
    if (st.hint) {
      const [x, z] = this.mount(st.hint),
        p = this.proj(x, 0.62, z);
      g.beginPath();
      g.arc(p[0], p[1], T * (0.5 + 0.12 * Math.sin(t * 5)), 0, TAU);
      g.setLineDash([5, 5]);
      g.strokeStyle = '#1557ff';
      g.lineWidth = 2.5;
      g.stroke();
      g.setLineDash([]);
    }
    if (st.nums)
      devs.forEach((q, i) => {
        const [x, z] = this.mount(q),
          p = this.proj(x, q.k === 'contact' ? 0.8 : isTrip(q.k) ? 0.3 : 0.66, z),
          f = Math.max(11, Math.min(15, T * 0.38)),
          X = p[0] + Math.max(10, T * 0.34),
          Y = p[1] - Math.max(10, T * 0.34);
        if (i === st.cut) {
          const r = Math.max(7, T * 0.26);
          for (const [c, w] of [
            ['#fff', 7],
            [ink, 3]
          ]) {
            g.strokeStyle = c;
            g.lineWidth = w;
            g.beginPath();
            g.moveTo(p[0] - r, p[1] - r);
            g.lineTo(p[0] + r, p[1] + r);
            g.moveTo(p[0] + r, p[1] - r);
            g.lineTo(p[0] - r, p[1] + r);
            g.stroke();
          }
        }
        g.fillStyle = n > 0.5 ? '#fff' : ink;
        g.beginPath();
        g.arc(X, Y, f * 0.68, 0, TAU);
        g.fill();
        g.fillStyle = n > 0.5 ? ink : '#fff';
        g.font = `600 ${f}px "Barlow Condensed",sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(i + 1, X, Y + f * 0.05);
      });
    if (st.cursor >= 0) {
      const x = st.cursor % m.W,
        z = (st.cursor / m.W) | 0;
      g.beginPath();
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1]
      ].forEach(([a, b], i) => {
        const p = this.proj(x + a, 0.01, z + b);
        i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]);
      });
      g.closePath();
      g.strokeStyle = '#1557ff';
      g.lineWidth = 2.5;
      g.stroke();
    }
    if (st.way) PCR.drawWay(g, st.way, (x, y) => this.proj(x, 0.03, y), T);
    if (st.eye) {
      const p = this.proj(st.eye.x, 1.05, st.eye.y),
        f = Math.max(20, T * 0.8) * (1 + 0.06 * Math.sin(t * 14));
      g.font = `700 ${f}px "Barlow Condensed",sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'alphabetic';
      g.strokeStyle = ink;
      g.lineWidth = f * 0.17;
      g.fillStyle = '#ffc917';
      g.strokeText('!', p[0], p[1]);
      g.fillText('!', p[0], p[1]);
    }
    if (st.hearts)
      for (const h of st.hearts) {
        if (h.a < 0) continue;
        const p = this.proj(h.x + Math.sin(h.a * 6 + h.s) * 0.12, 0.5 + h.a * 0.9, h.y + 0.4),
          s = Math.max(4, T * 0.13);
        g.globalAlpha = 1 - h.a;
        g.fillStyle = '#ffc917';
        const [x, y] = p;
        g.beginPath();
        g.moveTo(x, y + s);
        g.bezierCurveTo(x - s * 2, y - s * 0.4, x - s * 0.8, y - s * 1.6, x, y - s * 0.5);
        g.bezierCurveTo(x + s * 0.8, y - s * 1.6, x + s * 2, y - s * 0.4, x, y + s);
        g.fill();
      }
    g.globalAlpha = 1;
  }
}
export const supported = (() => {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch (e) {
    return false;
  }
})();
export { Board3D };
