import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as PC from '../src/engine.js';
import * as R from '../src/rules.js';
import * as D from '../src/content.js';
import { decodeDare, decodeMap, encodeDare, encodeMap } from '../src/share.js';
import { run } from './score.js';
import * as W from '../src/walk.js';

const NOW = new Date('2026-12-29T15:00:00Z'),
  DAY = '2026-12-29',
  bad = (f, re) => assert.throws(f, e => re.test(e.message));
/* soluzione valida di un edificio: la trova il progettista */
const solve = l =>
    PC.design(PC.parse(l.map), {
      allow: R.KS.filter(k => k !== 'ptz' && l.stock[k]),
      stock: l.stock,
      cat: l.cat,
      cut: l.cut,
      iters: 6000,
      seed: 5
    }).devs,
  day = R.finish(R.daily(DAY)),
  good = solve(day),
  pay = d => R.encDaily(DAY, d);

test('i sedici incarichi e le sette lezioni si risolvono al costo dichiarato', () => {
  for (const l of [...D.levels, ...D.lessonMaps]) {
    const m = PC.parse(l.map),
      d = l.sol.map(([k, c, a]) => ({ k, c, a })),
      loop = PC.catLoop(m, l.cat);
    assert.equal(PC.costOf(d), l.par, l.id);
    assert.ok(PC.burgle(m, d, l.cut).e >= 100, l.id);
    for (const q of d) {
      assert.ok(PC.mountable(m, q.k, q.c), l.id);
      assert.ok(!PC.falseAlarm(m, q, loop), l.id);
    }
  }
});
test('in ogni infiltrazione un percorso che passa esiste', () => {
  for (const l of D.red) {
    const b = D.levels.find(x => x.id === l.id),
      r = PC.burgle(
        PC.parse(b.map),
        l.devs.map(([k, c, a, o]) => ({ k, c, a, o }))
      );
    assert.ok(r.e < 60, l.id);
    assert.ok(Math.abs(r.e - l.opt) < 1.5, `${l.id} ${r.e} ${l.opt}`);
  }
});
test('stesso codice, stesso edificio (impronte fissate)', () => {
  const f = l => R.hash(JSON.stringify([l.map, l.cat, l.par, l.budget, l.stock]));
  assert.deepEqual(
    [f(day), f(R.finish(R.daily('2027-01-03'))), f(R.finish(R.stage('2026W53', 1))), f(R.finish(R.stage('2026W53', 8)))],
    JSON.parse(fs.readFileSync(new URL('./impronte.json', import.meta.url)))
  );
});
test('trenta giorni di fila hanno una soluzione entro il budget', () => {
  let d = DAY;
  for (let i = 0; i < 30; i++) {
    const l = R.finish(R.daily(d));
    assert.ok(l.par >= 150 && l.par <= l.budget);
    d = R.shiftDay(d, 1);
  }
});
test('giorno e settimana seguono Roma', () => {
  assert.equal(R.dayOf(new Date('2026-12-29T22:59:00Z')), DAY);
  assert.equal(R.dayOf(new Date('2026-12-29T23:01:00Z')), '2026-12-30');
  assert.equal(R.dayOf(new Date('2027-07-01T22:30:00Z')), '2027-07-02');
  assert.equal(R.weekOf('2027-01-03'), '2026W53');
  assert.equal(R.weekOf('2027-01-04'), '2027W01');
});
test('una soluzione onesta passa, con i numeri ricalcolati', () => {
  const v = R.verify(pay(good), NOW);
  assert.equal(v.cost, PC.costOf(good));
  assert.ok(v.e >= 100);
});
test('anticheat: ogni scorciatoia è respinta', () => {
  bad(() => R.verify(pay(good.slice(0, 1)), NOW), /ladra riesce/);
  bad(() => R.verify(pay([...good, good[0]]), NOW), /stessa casella/);
  bad(() => R.verify(pay([{ ...good[0], c: 0 }]), NOW), /non si può/);
  bad(() => R.verify(pay(good), new Date('2026-12-30T12:00:00Z')), /non è in gara/);
  bad(() => R.verify('D1.20261229.', NOW), /illeggibile/);
  bad(() => R.verify('D1.20261229.zzzz', NOW), /illeggibile/);
  bad(() => R.verify('E1.2027W09.' + R.enc(good), NOW), /non è in gara/);
  bad(() => R.verify({ cost: 1 }, NOW), /non valida/);
  const m = PC.parse(day.map),
    many = [];
  for (let c = 0; c < m.N && many.length <= day.stock.fix; c++) if (PC.mountable(m, 'fix', c)) many.push({ k: 'fix', c, a: 0 });
  bad(() => R.verify(pay(many), NOW), /furgone|budget/);
});
test('turno infinito: punti ricalcolati edificio per edificio', () => {
  const s = [1, 2].map(n => R.finish(R.stage('2026W53', n))),
    d = s.map(solve),
    v = R.verify(R.encEndless('2026W53', d), NOW);
  assert.equal(v.stages, 2);
  assert.equal(
    v.points,
    s.reduce((a, l, i) => a + R.points(l, PC.costOf(d[i])), 0)
  );
  bad(() => R.verify(R.encEndless('2026W53', [d[1], d[0]]), NOW), /edificio 1/);
});
test('classifica: una chiave, una riga; la lista piena non promette posti', () => {
  let l = [];
  for (const [id, name, cost] of [
    ['k', 'pippo', 300],
    ['k', 'Pippo', 280],
    ['z', 'altro', 290]
  ])
    l = R.insert(l, { id, name, cost, e: 101, at: name }).list;
  assert.deepEqual(
    l.map(r => r.name),
    ['Pippo', 'altro']
  );
  const full = Array.from({ length: 200 }, (_, i) => ({ name: 'n' + i, cost: 100, e: 101, at: '1' })),
    r = R.insert(full, { name: 'x', cost: 900, e: 101, at: '2' });
  assert.equal(r.kept, false);
  assert.equal(r.rank, 0);
  assert.ok(R.NAME.test('Zoë 7') && !R.NAME.test('Рippo') && !R.NAME.test('<b>'));
});
test('classifica: copiare non fa superare, peggiorare non toglie', () => {
  let l = [];
  const add = (name, cost, e, at) => {
    const r = R.insert(l, { name, cost, e, at });
    l = r.list;
    return r;
  };
  add('a', 300, 110, '1');
  assert.equal(add('b', 300, 110, '2').rank, 2);
  assert.equal(add('c', 290, 101, '3').rank, 1);
  assert.equal(add('a', 310, 150, '4').kept, false);
  assert.equal(add('b', 280, 100, '5').rank, 1);
  assert.deepEqual(
    l.map(r => r.name),
    ['b', 'c', 'a']
  );
});
test('la issue viene letta senza fidarsi del testo', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')),
    r = run({ body: 'costo: 1 euro!!\n```\n' + pay(good) + '\n```', user: 'prova-1', at: NOW.toISOString(), dir });
  assert.equal(r.rank, 1);
  assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'daily', DAY + '.json')))[0].cost, PC.costOf(good));
  bad(() => run({ body: '$(rm -rf /)', user: 'x', at: NOW.toISOString(), dir }), /codice di gioco/);
  bad(() => run({ body: pay(good), user: '../x', at: NOW.toISOString(), dir }), /nome utente/);
});
test('codici delle piante: andata e ritorno identici, spazzatura respinta', () => {
  for (const l of D.levels) {
    const d = decodeMap(encodeMap(l));
    assert.deepEqual(d.map, l.map, l.id);
    assert.deepEqual(d.cat, l.cat || []);
  }
  for (const x of [
    '',
    'M2-22-',
    'M2-99-W999-',
    'M2-8-W999W999W999-',
    'M2-10-Wz5W-',
    '<img src=x>',
    'M2-10-W60-',
    'M2-08-' + 'W'.repeat(900) + '-',
    null,
    {},
    'M2-10-a60-zz'
  ])
    assert.throws(() => decodeMap(x));
});
test('sfide: solo impianti ben formati', () => {
  const l = D.levels[0],
    devs = l.sol.map(([k, c, a]) => ({ k, c, a })),
    c = encodeDare({ kind: 'blue', id: l.id }, devs);
  assert.deepEqual(decodeDare(c).devs, devs);
  for (const x of [
    '',
    'b-tabacchi',
    'b-tabacchi~',
    'b-nonesiste~000a',
    'g-20269999~000a',
    'g-20200101~000a',
    'b-__proto__~000a',
    c + '~x',
    'b-tabacchi~' + '000a'.repeat(30)
  ])
    assert.throws(() => decodeDare(x), null, x);
});
test('barriere e tappeti: angoli e pose impossibili respinti', () => {
  const c = good[0].c;
  bad(() => R.verify(pay([{ k: 'beam', c, a: 45 }]), NOW), /orientamento/);
  bad(() => R.verify(pay([{ k: 'mat', c, a: 90 }]), NOW), /orientamento/);
});
test('infiltrati: ogni casella toccata si raggiunge senza urtare muri', () => {
  for (const l of D.red) {
    const m = PC.parse(D.levels.find(x => x.id === l.id).map),
      shun = new Set(l.devs.flatMap(([k, c, a, o]) => PC.trips(m, { k, c, a, o }))),
      [ex, ey] = [(m.entries[0] % m.W) + 0.5, ((m.entries[0] / m.W) | 0) + 0.5];
    for (let c = 0; c < m.N; c++) {
      if (m.solid[c]) continue;
      const to = [(c % m.W) + 0.5, ((c / m.W) | 0) + 0.5],
        way = W.route(m, [ex, ey], to, shun);
      if (!way) continue;
      assert.deepEqual(way[way.length - 1], to, `${l.id} ${c}`);
      let a = [ex, ey];
      for (const b of way) {
        const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05) || 1;
        for (let i = 0; i <= n; i++) assert.ok(W.free(m, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n), `${l.id} ${c}`);
        a = b;
      }
    }
    // toccare la teca porta dove si prende il bottino
    for (const q of m.loots) {
      const [x, y] = W.route(m, [ex, ey], [(q % m.W) + 0.5, ((q / m.W) | 0) + 0.5], shun).at(-1);
      assert.ok(m.goal[(y | 0) * m.W + (x | 0)], l.id);
    }
  }
});
test('infiltrati: la strada automatica gira attorno a un tappeto, se può', () => {
  const m = PC.parse(['#######', '#.....#', 'E.....#', '#.....#', '#######']),
    hit = (way, c) => {
      let a = [1.5, 2.5];
      for (const b of way) {
        for (let i = 0; i <= 50; i++)
          if (Math.floor(a[1] + ((b[1] - a[1]) * i) / 50) * 7 + Math.floor(a[0] + ((b[0] - a[0]) * i) / 50) === c) return true;
        a = b;
      }
      return false;
    };
  assert.ok(hit(W.route(m, [1.5, 2.5], [5.5, 2.5]), 17));
  assert.ok(!hit(W.route(m, [1.5, 2.5], [5.5, 2.5], new Set([17])), 17));
  assert.ok(hit(W.route(m, [1.5, 2.5], [3.5, 2.5], new Set([17])), 17), 'se lo tocchi apposta ci vai');
  assert.equal(W.route(m, [1.5, 2.5], [30, 30]), null);
});
test('levetta: segue il dito che scappa e raddrizza le direzioni quasi dritte', () => {
  const s = new W.Stick([100, 100]).to([104, 100]);
  assert.ok(!s.on);
  s.to([300, 100]);
  assert.ok(s.on && Math.abs(s.o[0] - 260) < 1e-6);
  s.to([240, 100]);
  assert.ok(s.v[0] < 0, 'inverte subito');
  assert.deepEqual(W.lane(10, 1), [1, 0]);
  assert.deepEqual(W.lane(-1, -10), [0, -1]);
  assert.deepEqual(W.lane(5, 4), [5, 4]);
});
