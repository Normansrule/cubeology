/* The rules of practice (web/practice.js): every case can be set up, done means done, and the choices are fair.
   node tests/js/practice.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../../web/cube.js'), S = require('../../web/stages.js'), Speed = require('../../web/speed.js'), P = require('../../web/practice.js'), Say = require('../../web/say.js');
const read = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '../vectors', n + '.json'), 'utf8')).cases;
const OLL = read('oll'), PLL = read('pll'), LIB = Speed.library(OLL, PLL), CASES = P.cases(OLL, PLL), IDS = CASES.map((c) => c.id);

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 4).join('\n     ')); }
}
let seed = 20261230;
function random() { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; }
const FACE_TURNS = 'URFDLB'.split('').flatMap((f) => [f, f + "'", f + '2']);
const scramble = (n = 30) => C.apply(C.solved(), Array.from({ length: n }, () => FACE_TURNS[Math.floor(random() * 18)]).join(' '));
const AIM = ['', 'U', 'U2', "U'"];

/* ---------- the cases ---------- */
test('all 78 cases can be set up, 20 different ways each', () => {
  assert.strictEqual(IDS.length, 78);
  assert.strictEqual(new Set(IDS).size, 78);
  for (const c of CASES) for (let k = 0; k < 20; k++) {
    const last = Speed.lastLayer(P.position(c.id, CASES, random), LIB);
    assert.ok(last, c.id + ' leaves the first two layers home');
    assert.strictEqual(c.set === 'orient' ? last.oll.name : last.pll.name, c.name);
    if (c.set === 'permute') assert.strictEqual(last.oll, null);
  }
});
test('an orient case arrives with different finishes', () => {
  const seen = new Set();
  for (let k = 0; k < 40; k++) {
    const s = P.position('orient/' + OLL[5].name, CASES, random), last = Speed.lastLayer(s, LIB);
    const after = Speed.lastLayer(C.apply(s, last.oll.moves.join(' ')), LIB);
    seen.add(after && after.pll ? after.pll.name : 'none');
  }
  assert.ok(seen.size >= 10, seen.size + ' finishes');
});
test('done means done', () => {
  for (const c of CASES) {
    const s = P.position(c.id, CASES, random), last = Speed.lastLayer(s, LIB), moves = (c.set === 'orient' ? last.oll : last.pll).moves;
    assert.ok(!P.caseDone(c.set, s), c.id + ' is not done before it starts');
    assert.ok(P.caseDone(c.set, C.apply(s, moves.join(' '))), c.id);
    /* one turn short, unless that turn is only of the top, which does not matter */
    let end = moves.length - 1;
    while ('xyz'.includes(moves[end][0])) end--;      /* turning the whole cube is not a turn */
    if (moves[end][0] !== 'U') assert.ok(!P.caseDone(c.set, C.apply(s, moves.slice(0, end).join(' '))), c.id + ', one turn short');
    /* and however the whole cube is held */
    assert.ok(P.caseDone(c.set, C.apply(s, moves.join(' ') + ' x y')), c.id + ', held another way');
  }
  assert.ok(P.caseDone('orient', P.position('permute/T', CASES, random)), 'a permute case left over does not matter');
  assert.ok(!P.caseDone('permute', P.position('permute/T', CASES, random)));
});
test('a case never comes twice running, and every case can come', () => {
  const history = [], seen = new Set();
  for (let k = 0; k < 2000; k++) { const id = P.pickCase(history, IDS, random); if (k) assert.notStrictEqual(id, history[k - 1].id); history.push({ id, when: k, ms: 1, right: true }); seen.add(id); }
  assert.strictEqual(seen.size, 78);
  assert.strictEqual(P.pickCase([{ id: 'permute/T' }], ['permute/T'], random), 'permute/T');
  assert.strictEqual(P.pickCase.plain, true);
});
test('the summary, against a history worked out by hand', () => {
  const h = [['permute/T', 3000, true], ['permute/T', 1000, true], ['permute/Y', 9000, false], ['permute/T', 500, false], ['permute/T', 2000, true], ['permute/Y', null, true]]
    .map(([id, ms, right], when) => ({ id, ms, right, when }));
  assert.deepStrictEqual(P.summary(h, CASES).map((r) => [r.id, r.seen, r.missed, r.middle]).sort(), [['permute/T', 4, 1, 2000], ['permute/Y', 2, 1, null]]);
});
test('four different names to choose from, the right one once', () => {
  const ids = IDS.filter((i) => i.startsWith('permute')), first = {};
  for (let k = 0; k < 1000; k++) {
    const id = ids[k % 21], o = P.options(id, ids, random);
    assert.strictEqual(new Set(o).size, 4);
    assert.strictEqual(o.filter((x) => x === id).length, 1);
    first[o.indexOf(id)] = (first[o.indexOf(id)] || 0) + 1;
  }
  for (const at of [0, 1, 2, 3]) assert.ok(first[at] > 180, 'the answer sits in place ' + at + ' ' + first[at] + ' times');
});
test('the front and right sides are enough to name every permute case', () => {
  const seen = {};
  const rows = [18, 19, 20, 9, 10, 11];      /* the top row of the front, then of the right */
  for (const c of [{ name: 'none', alg: '' }, ...PLL]) for (const before of AIM) for (const after of AIM) {
    const s = C.apply(C.upright(C.apply(C.apply(C.solved(), before), C.inverse(C.parse(c.alg)))), after), view = rows.map((i) => s[i]).join('');
    (seen[view] = seen[view] || new Set()).add(c.name);
  }
  for (const v of Object.keys(seen)) assert.strictEqual(seen[v].size, 1, v + ': ' + [...seen[v]]);
  assert.strictEqual(Object.keys(seen).length, 288);
});

/* ---------- your next move ---------- */
test('the app’s own moves reach every goal, and no goal is reached before its step begins', () => {
  let steps = 0;
  for (let k = 0; k < 150; k++) {
    let s = scramble();
    const r = S.solve(s, 'lbl');
    assert.ok(r.ok);
    for (const step of r.steps) {
      const goal = P.goalFor(step, s);
      assert.ok(!P.reached(s, goal), step.title + ' has not begun');
      s = C.apply(s, step.moves.join(' '));
      assert.ok(P.reached(s, goal), step.title);
      steps++;
    }
    assert.ok(C.isSolved(s));
  }
  assert.ok(steps > 1500);
});
test('a different way counts, and so does a different piece of the same layer', () => {
  for (let k = 0; k < 40; k++) {
    const s = scramble(), step = S.solve(s, 'lbl').steps[0], goal = P.goalFor(step, s);
    /* the whole cross at once is not how the step goes, and it is progress */
    if (step.stage === 'Cross') assert.ok(P.reached(C.apply(s, S.crossBest(s, 1)[0].join(' ')), goal));
    assert.ok(P.reached(C.apply(s, step.moves.join(' ') + ' y'), goal), 'and turning the whole cube afterwards does not undo it');
  }
});
test('breaking an earlier piece does not count', () => {
  for (let k = 0; k < 40; k++) {
    let s = scramble();
    const steps = S.solve(s, 'lbl').steps, at = steps.findIndex((x) => x.stage === 'First layer');
    steps.slice(0, at).forEach((x) => { s = C.apply(s, x.moves.join(' ')); });
    const goal = P.goalFor(steps[at], s), done = C.apply(s, steps[at].moves.join(' '));
    assert.ok(P.reached(done, goal));
    for (const m of ['D', 'F2', 'L2']) assert.ok(!P.reached(C.apply(done, m), goal), m);
  }
});

test('worked out again after every step, the solve still ends', () => {
  for (let k = 0; k < 60; k++) {
    let s = scramble(), n = 0;
    while (!C.isSolved(s)) { assert.ok(++n < 40, 'going round in circles'); s = C.apply(s, S.solve(s, 'lbl').steps[0].moves.join(' ')); }
  }
});

/* ---------- a round ---------- */
test('inspection, to the hundredth', () => {
  const at = (s) => { const r = P.inspection(s * 1000); return [r.call, r.penalty]; };
  assert.deepStrictEqual([7.99, 8, 11.99, 12, 14.99, 15, 16.99, 17].map(at), [[null, 0], ['8 seconds', 0], ['8 seconds', 0], ['12 seconds', 0], ['12 seconds', 0], ['12 seconds', 2], ['12 seconds', 2], ['12 seconds', 'DNF']]);
});
test('a time is cut to hundredths, and penalties add up', () => {
  const r = (ms, inspectionMs, end) => P.result({ ms, inspectionMs, end }).ms;
  assert.strictEqual(r(9999, 0, 'solved'), 9990);
  assert.strictEqual(r(10000, 15000, 'solved'), 12000);
  assert.strictEqual(r(10000, 16990, 'one turn'), 14000);
  assert.strictEqual(r(601999, 0, 'solved'), 601000);
  for (const o of [{ ms: 9000, inspectionMs: 17000, end: 'solved' }, { ms: 9000, inspectionMs: 0, end: 'not solved' }]) assert.deepStrictEqual(P.result(o), { ms: null, dnf: true, extra: 0 });
});
test('the average of five: best and worst out, one unfinished solve allowed, rounded and not cut', () => {
  const T = (...list) => P.averageOf5(list.map((ms) => ({ ms, dnf: ms === null })));
  assert.deepStrictEqual(T(12000, 10000, 11000, 15000, 13000), { ms: 12000, dnf: false, best: 1, worst: 3 });
  assert.deepStrictEqual(T(12000, null, 11000, 15000, 13000), { ms: 13330, dnf: false, best: 2, worst: 1 });
  assert.deepStrictEqual(T(null, 10000, null, 15000, 13000), { ms: null, dnf: true, best: 1, worst: 2 });
  assert.strictEqual(T(1000, 10000, 10000, 10020, 20000).ms, 10010, '10.0066 is 10.01 rounded (9f1), and 10.00 cut');
  assert.deepStrictEqual(T(9000, 9000, 9000, 9000, 9000), { ms: 9000, dnf: false, best: 0, worst: 4 });
});
test('the day’s seed, on both sides of midnight', () => {
  assert.strictEqual(P.daySeed(new Date(2026, 11, 29, 23, 59, 59)), '20261229');
  assert.strictEqual(P.daySeed(new Date(2026, 11, 30, 0, 0, 0)), '20261230');
  assert.strictEqual(P.daySeed(new Date(2027, 0, 5)), '20270105');
});

/* ---------- the cross ---------- */
test('a cross of each length, 200 of each, on cubes that can be solved', () => {
  for (let n = 3; n <= 8; n++) {
    const seen = new Set();
    for (let k = 0; k < 200; k++) {
      const s = S.crossCube(n, random);
      assert.strictEqual(S.crossDistance(s), n);
      assert.strictEqual(C.impossibleStickers(s).length, 0);
      if (k < 20) assert.ok(S.solve(s, 'lbl').ok, 'solvable');
      seen.add(P.CROSS.map((p) => Say.place(s, p)).join());
    }
    assert.ok(seen.size > (n === 8 ? 20 : 100), n + ': ' + seen.size + ' different');
  }
  assert.strictEqual(S.crossCube(9, random), null);
});

/* ---------- look ahead ---------- */
test('the piece really ends where the answer says, and really moves', () => {
  for (let k = 0; k < 1000; k++) {
    const n = 2 + (k % 7), q = P.lookAhead(n, random), end = C.apply(q.state, q.moves);
    assert.strictEqual(q.moves.length, n);
    assert.ok(q.moves.every((m) => 'URFDLB'.includes(m.base)));
    assert.strictEqual(Say.place(end, q.piece), q.answer);
    assert.strictEqual(new Set(q.options).size, 4);
    assert.strictEqual(q.options.filter((x) => x === q.answer).length, 1);
    assert.ok(/top|front|right/.test(Say.place(q.state, q.piece)), 'it can be seen at the start');
  }
});

console.log(passed + ' passed' + (failed ? ', ' + failed + ' failed' : ''));
process.exit(failed ? 1 : 0);
