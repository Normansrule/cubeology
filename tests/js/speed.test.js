/* The speedcuber's solve (web/speed.js): every cube is solved, in about the turns a good cuber takes, and every reason it
   gives is true of that cube.
   node tests/js/speed.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../../web/cube.js'), S = require('../../web/stages.js'), Speed = require('../../web/speed.js');
const cases = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '../vectors', n + '.json'), 'utf8')).cases;
const OLL = cases('oll'), PLL = cases('pll'), LIB = Speed.library(OLL, PLL);

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 4).join('\n     ')); }
}
let seed = 20261229;
function rand(n) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }
/* any position a real cube can reach, each as likely as the next: pieces dealt out, then the three rules kept */
function position() {
  const home = C.solved(), s = C.solved();
  function deal(n) { const a = Array.from({ length: n }, (_, i) => i); let odd = 0; for (let i = n - 1; i > 0; i--) { const j = rand(i + 1); if (j !== i) { [a[i], a[j]] = [a[j], a[i]]; odd ^= 1; } } return [a, odd]; }
  const [corners, odd] = deal(8);
  let edges, same;
  do { [edges, same] = deal(12); } while (same !== odd);
  for (const [slots, dealt] of [[C.CORNER_FACELETS, corners], [C.EDGE_FACELETS, edges]]) {
    const ways = slots[0].length;
    let sum = 0;
    dealt.forEach((piece, i) => {
      const turn = i < dealt.length - 1 ? rand(ways) : (ways - (sum % ways)) % ways;
      sum += turn;
      for (let k = 0; k < ways; k++) s[slots[i][(k + turn) % ways]] = home[slots[piece][k]];
    });
  }
  return s;
}
const after = (state, moves) => C.apply(state, moves.join(' '));
const has = (state, places) => { const c = S.fromState(state); return places.every((p) => c.pieceSolved(p)); };
const crossed = () => { const s = position(); return after(s, S.crossBest(s, 1)[0]); };
const open = (state) => Speed.SLOTS.filter((s) => !has(state, [s.corner, s.edge]));

/* ---------- the cross ---------- */
test('the cross table holds every arrangement of the four edges, and none needs more than 8 turns', () => {
  assert.deepStrictEqual(Array.from(S.crossCounts()), [1, 15, 158, 1394, 9809, 46381, 97254, 34966, 102]);
  assert.strictEqual(S.crossCounts().reduce((a, b) => a + b), 24 * 22 * 20 * 18);
});
test('every best cross is as long as the table says, makes the cross, and is listed once', () => {
  for (let i = 0; i < 200; i++) {
    const s = position(), d = S.crossDistance(s), all = S.crossBest(s, 30), seen = new Set();
    assert(all.length >= 1);
    for (const way of all) {
      assert.strictEqual(way.length, d);
      assert(has(after(s, way), S.CROSS_HOMES));
      /* opposite faces turn in either order, so put each run of them in one order before comparing */
      const key = way.join(' ').replace(/([UDLRFB])(\S*) ([UDLRFB])(\S*)/g, (m, a, x, b, y) => ('UD LR FB'.includes(b + a) ? b + y + ' ' + a + x : m));
      assert(!seen.has(key), key); seen.add(key);
    }
  }
  assert.deepStrictEqual(S.crossBest(C.solved(), 5), [[]]);
});

/* ---------- the pairs ---------- */
test('27 building blocks of up to 3 turns keep the cross, and each says which slots it disturbs', () => {
  assert.strictEqual(Speed.blocks().length, 27);
  for (const b of Speed.blocks()) {
    const s = after(C.solved(), b.moves);
    assert(has(s, S.CROSS_HOMES));
    Speed.SLOTS.forEach((slot, k) => assert.strictEqual(!has(s, [slot.corner, slot.edge]), !!(b.slots >> k & 1), b.moves.join(' ')));
  }
});
test('every pair option puts its pair in and leaves the cross and the finished pairs alone, best first', () => {
  for (let i = 0; i < 100; i++) {
    let s = crossed();
    for (let left = open(s); left.length; left = open(s)) {
      const options = Speed.pairOptions(s), done = Speed.SLOTS.filter((x) => !left.includes(x));
      assert.deepStrictEqual(new Set(options.map((o) => o.slot.name)), new Set(left.map((x) => x.name)), 'one for each unfinished slot');
      options.forEach((o, k) => {
        assert.strictEqual(o.turns, o.moves.length);
        assert(k === 0 || Speed.pairCost(options[k - 1].moves) <= Speed.pairCost(o.moves));
        const t = after(s, o.moves);
        assert(has(t, S.CROSS_HOMES.concat([o.slot.corner, o.slot.edge])));
        done.forEach((d) => assert(has(t, [d.corner, d.edge])));
      });
      s = after(s, options[0].moves);
    }
  }
});
test('the pair chosen is the one pairCost likes best, whatever it counts', () => {
  const shipped = Speed.pairCost, s = crossed();
  try {
    Speed.pairCost = (moves) => -moves.length;
    const lengths = Speed.pairOptions(s).map((o) => o.turns);
    assert.deepStrictEqual(lengths, lengths.slice().sort((a, b) => b - a));
  } finally { Speed.pairCost = shipped; }
});

/* ---------- the last layer ---------- */
test('every library case ends upright, and the library solves each of its own cases', () => {
  for (const [set, key] of [[OLL, 'oll'], [PLL, 'pll']]) set.forEach((c, i) => {
    const alg = LIB[key][i], s = after(C.solved(), alg.moves);
    assert.deepStrictEqual([4, 13, 22, 31, 40, 49].map((k) => s[k]).join(''), 'URFDLB', c.name);
    const setup = C.apply(C.solved(), C.format(C.inverse(C.parse(alg.moves.join(' '))))), plan = Speed.lastLayer(setup, LIB);
    assert(plan && plan[key], c.name);
    assert.strictEqual(plan[key].name, c.name);
  });
});
test('a part of the last layer that needs nothing is null, and an unfinished cube has no last layer yet', () => {
  const solved = Speed.lastLayer(C.solved(), LIB);
  assert(solved.oll === null && solved.pll === null && solved.end.length === 0);
  const turned = Speed.lastLayer(C.after('U'), LIB);
  assert(turned.oll === null && turned.pll === null && turned.end.join() === "U'");
  assert.strictEqual(Speed.lastLayer(C.after('R'), LIB), null);
});

/* ---------- the whole solve ---------- */
const COLOR = { yellow: 'U', red: 'R', blue: 'F', white: 'D', orange: 'L', green: 'B' };
test('1000 random cubes: all solved, 60 turns or fewer on average, and every reason is true', () => {
  const N = 1000, totals = [], stage = {};
  for (let i = 0; i < N; i++) {
    let s = position(), placed = [];
    const r = Speed.solve(s, LIB);
    assert(r.ok, r.failedAt);
    assert.deepStrictEqual(r.moves, [].concat(...r.steps.map((x) => x.moves)));
    totals.push(C.length(C.parse(r.moves.join(' '))));
    for (const step of r.steps) {
      assert(step.moves.length > 0 && step.head && step.why && step.say.length > 40 && step.say.length < 230, step.title + ': ' + step.say);
      stage[step.stage] = (stage[step.stage] || 0) + C.length(C.parse(step.moves.join(' '))) / N;
      if (step.stage === 'Cross') {
        assert(step.say.includes(' in ' + S.crossDistance(s) + ' turn'));
        const far = S.crossCounts().slice(S.crossDistance(s)).reduce((a, b) => a + b);
        assert(step.why.includes(' ' + far.toLocaleString('en-US') + ' of them'), step.why);
      }
      if (step.stage === 'First two layers') {
        const costs = Speed.pairOptions(s).map((o) => o.turns);
        assert(step.say.includes(': ' + costs[0] + ' turn'), step.say);
        assert.strictEqual(/quickest/.test(step.say), costs.length > 1 && costs[1] > costs[0]);
        assert.deepStrictEqual(step.others, costs.slice(1));
        if (costs.length > 1) assert.deepStrictEqual(step.why.split(' would take ')[1].match(/^[\d, and]+/)[0].match(/\d+/g).map(Number), costs.slice(1));
        const named = step.head.match(/white|yellow|red|orange|blue|green/g).map((c) => COLOR[c]).sort().join('');
        assert(step.pieces.includes(named), step.head);
        const cube = S.fromState(s), slot = Speed.SLOTS.find((x) => step.title.includes(x.name));
        assert.strictEqual(/Both the corner and the edge are on top/.test(step.why), cube.home(slot.corner).p[1] === 1 && cube.home(slot.edge).p[1] === 1);
        assert.strictEqual(/both down in slots/.test(step.why), cube.home(slot.corner).p[1] < 1 && cube.home(slot.edge).p[1] < 1);
      }
      if (step.oll) assert(step.say.includes(step.oll) && step.why.includes('number ' + OLL.find((c) => c.name === step.oll).number + ' of 57'));
      s = after(s, step.moves);
      assert(has(s, S.CROSS_HOMES));
      if (step.stage === 'First two layers') placed.push(...['corner', 'edge'].map((w) => Speed.SLOTS.find((x) => step.title.includes(x.name))[w]));
      if (/layer$/.test(step.stage)) placed = [].concat(...Speed.SLOTS.map((x) => [x.corner, x.edge]));
      assert(has(s, placed), step.title + ' undoes a pair');
      if (step.stage === 'Permute the last layer') assert(C.isSolved(s));
      if (step.stage === 'Orient the last layer') assert(s.slice(0, 9).every((x) => x === 'U'));
    }
    assert(C.isSolved(s));
  }
  totals.sort((a, b) => a - b);
  const mean = totals.reduce((a, b) => a + b) / N;
  console.log('     ' + mean.toFixed(1) + ' turns on average, ' + totals[Math.floor(0.9 * N)] + ' or fewer nine times in ten, ' + totals[N - 1] + ' at most; ' +
    Object.entries(stage).map(([k, v]) => k + ' ' + v.toFixed(1)).join(', '));
  assert(mean <= 60, 'mean ' + mean);
});
test('finished work is left out', () => {
  assert.deepStrictEqual(Speed.solve(C.solved(), LIB).steps, []);
  assert(Speed.solve(C.solved(), LIB).ok);
  assert(!Speed.solve(crossed(), LIB).steps.some((s) => s.stage === 'Cross'));
  const one = Speed.solve(C.after("R U R'"), LIB);
  assert.deepStrictEqual([one.steps.length, one.steps[0].stage], [1, 'First two layers']);
  const turn = Speed.solve(C.after('U2'), LIB);
  assert.strictEqual(turn.ok && turn.moves.join(' '), 'U2');
});
test('other colors and other ways up work, and are not called by the wrong color', () => {
  const start = "R U2 F' L D B2 R'", dull = { U: '1', R: '2', F: '3', D: '4', L: '5', B: '6' };
  const odd = C.apply(C.after(start), 'x y').map((c) => dull[c]), r = Speed.solve(odd, LIB);
  assert(r.ok && C.isSolved(after(odd, r.moves)));
  r.steps.forEach((s) => assert(!/white|yellow|red |orange|blue|green/.test(s.head + s.say), s.say));
  const over = C.apply(C.after(start), 'x2'), q = Speed.solve(over, LIB);
  assert(q.ok && C.isSolved(after(over, q.moves)));
  assert(/yellow cross/.test(q.steps[0].head), 'yellow is on the bottom now');
});
test('an impossible cube fails quickly and names the stage', () => {
  const [a, b, c] = C.CORNER_FACELETS[0], [e, f] = C.EDGE_FACELETS;
  for (const [what, at] of [['twisted', [[a, b], [b, c], [c, a]]], ['flipped', [[e[0], e[1]], [e[1], e[0]]]], ['swapped', [[e[0], f[0]], [e[1], f[1]], [f[0], e[0]], [f[1], e[1]]]]]) {
    const s = position(), t = s.slice();
    at.forEach(([to, from]) => { t[to] = s[from]; });
    const t0 = Date.now(), r = Speed.solve(t, LIB);
    assert(!r.ok && r.failedAt, what);
    assert(Date.now() - t0 < 500, what + ' took ' + (Date.now() - t0));
  }
  assert.strictEqual(Speed.solve(C.after('R'), null).failedAt, 'library');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
