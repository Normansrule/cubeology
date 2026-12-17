// The engine for cubes of every size (web/nxn.js), checked against the 3x3 engine (web/cube.js) and against the
// rules any cube's turns must obey. Plain node, nothing to install: node tests/js/nxn.test.js
'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const X = require(path.join(root, 'web', 'nxn.js'));

let passed = 0;
const failures = [];
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log('ok   ' + name);
  } catch (e) {
    failures.push(name);
    console.log('FAIL ' + name + '\n     ' + String(e && e.stack || e).split('\n').slice(0, 6).join('\n     '));
  }
}
function lcg(seed) {
  let s = seed >>> 0;
  return (n) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % n; };
}
const SUF = ['', "'", '2'];
function randomSeq(rnd, bases, len) {
  return Array.from({ length: len }, () => bases[rnd(bases.length)] + SUF[rnd(3)]).join(' ');
}
/* every move one cube size knows, written out */
function allMoves(n) {
  const out = [];
  for (const f of 'URFDLB') {
    out.push(f, f + 'w');
    for (let k = 2; k <= n; k++) out.push(k + f, k + f + 'w');
  }
  out.push('x', 'y', 'z');
  if (n % 2 === 1) out.push('M', 'E', 'S');
  return out;
}

test('at N = 3 the sticker numbering is cube.js\'s (Kociemba\'s), sticker for sticker', () => {
  const t = X.cube(3);
  assert.equal(t.count, 54);
  t.stickers.forEach((s, i) => {
    assert.deepEqual(s.p.map((v) => v / 2), C.STICKERS[i].p, 'position of ' + i);
    assert.deepEqual(s.n, C.STICKERS[i].n, 'normal of ' + i);
  });
});

test('at N = 3 every move agrees with cube.js, alone and in 300 random sequences', () => {
  const t = X.cube(3);
  const same = [['R', 'R'], ['U', 'U'], ['F', 'F'], ['D', 'D'], ['L', 'L'], ['B', 'B'], ['M', 'M'], ['E', 'E'],
    ['S', 'S'], ['x', 'x'], ['y', 'y'], ['z', 'z'], ['Rw', 'r'], ['r', 'r'], ['Uw', 'u'], ['Fw', 'f'], ['Dw', 'd'],
    ['Lw', 'l'], ['Bw', 'b'], ['2R', "M'"], ['2L', 'M'], ['2U', "E'"], ['2D', 'E'], ['2F', 'S'], ['2B', "S'"],
    ['3Rw', 'x'], ['3Uw', 'y'], ['3Fw', 'z'], ['3R', 'L\''], ['3L', "R'"]];
  for (const [a, b] of same) {
    for (const s of SUF) assert.equal(t.after('(' + a + ')' + s).join(''), C.after('(' + b + ')' + s).join(''), a + s + ' = ' + b + s);
  }
  const rnd = lcg(33);
  const bases = 'URFDLBMESxyz'.split('').concat(['r', 'u', 'f', 'd', 'l', 'b']);
  for (let i = 0; i < 300; i++) {
    const seq = randomSeq(rnd, bases, 25);
    assert.equal(t.after(seq).join(''), C.after(seq).join(''), seq);
  }
});

test("the 2x2 is the 3x3's corners: 500 random face-turn sequences give the same corner stickers", () => {
  const two = X.cube(2), rnd = lcg(2);
  const map = two.stickers.map((s) => C.indexOf(s.p, s.n));   /* a 2x2 sticker at (+-1, +-1, +-1) is a 3x3 corner sticker */
  assert.ok(map.every((k) => k >= 0));
  assert.equal(new Set(map).size, 24);
  for (let i = 0; i < 500; i++) {
    const seq = randomSeq(rnd, 'URFDLB', 20);
    const a = two.after(seq), b = C.after(seq);
    map.forEach((k, j) => assert.equal(a[j], b[k], seq + ' at sticker ' + j));
  }
});

test('on every size from 2 to 7, every move is a permutation of the stickers with order 4, and its inverse undoes it', () => {
  for (let n = 2; n <= 7; n++) {
    const t = X.cube(n);
    const ids = Array.from({ length: t.count }, (_, k) => k);
    for (const mv of allMoves(n)) {
      const once = t.apply(ids, mv);
      assert.equal(new Set(once).size, t.count, n + 'x' + n + ' ' + mv + ' is not a permutation');
      assert.notDeepEqual(once, ids, n + 'x' + n + ' ' + mv + ' does nothing');
      let s = ids;
      for (let k = 1; k <= 4; k++) {
        s = t.apply(s, mv);
        if (k < 4) assert.notDeepEqual(s, ids, n + 'x' + n + ' ' + mv + ' has order ' + k);
      }
      assert.deepEqual(s, ids, n + 'x' + n + ' ' + mv + ' four times');
      assert.deepEqual(t.apply(t.apply(ids, mv), mv + "'"), ids, n + 'x' + n + ' ' + mv + " then " + mv + "'");
      assert.deepEqual(t.apply(ids, mv + '2'), t.apply(t.apply(ids, mv), mv), n + 'x' + n + ' ' + mv + '2');
    }
  }
});

test('wide turns are their layers together, rotations are every layer, and opposite faces commute', () => {
  for (let n = 2; n <= 7; n++) {
    const t = X.cube(n), same = (a, b) => assert.equal(t.after(a).join(''), t.after(b).join(''), n + 'x' + n + ': ' + a + ' = ' + b);
    for (let k = 2; k <= n; k++) {
      const layers = Array.from({ length: k - 1 }, (_, j) => (j + 2) + 'R').join(' ');
      same(k + 'Rw', 'R ' + layers);
      same(k + 'r', k + 'Rw');
    }
    same('Rw', '2Rw');
    same('x', n + 'Rw');
    same('x', 'R ' + Array.from({ length: n - 1 }, (_, j) => (j + 2) + 'R').join(' '));
    same('y', n + 'Uw');
    same('z', n + 'Fw');
    same("x'", n + 'Lw');
    same(n + 'R', "L'");
    same('R L', 'L R');
    if (n >= 3) same('2R 3R', '3R 2R');
    if (n % 2 === 1) {
      const mid = (n + 1) / 2;
      same('M', mid + 'L');
      same('E', mid + 'D');
      same('S', mid + 'F');
    }
  }
});

test('random sequences on 4x4 and 5x5 come back to solved when undone, and keep every color count', () => {
  for (const n of [4, 5]) {
    const t = X.cube(n), rnd = lcg(n * 101), moves = allMoves(n);
    for (let i = 0; i < 100; i++) {
      const seq = Array.from({ length: 40 }, () => moves[rnd(moves.length)] + SUF[rnd(3)]).join(' ');
      const st = t.after(seq);
      for (const f of 'URFDLB') assert.equal(st.filter((c) => c === f).length, n * n, seq);
      assert.ok(t.isSolved(t.apply(st, X.inverse(t.parse(seq)))), seq);
    }
  }
});

test('on every size, the R turn moves exactly the outer layer: N stickers on each of four faces and the whole R face', () => {
  for (let n = 2; n <= 7; n++) {
    const t = X.cube(n), moved = t.changed(t.solved(), t.after('R'));
    /* on the solved cube the R face stays red, so only the four side strips change color */
    assert.equal(moved.length, 4 * n, n + 'x' + n);
    const ids = Array.from({ length: t.count }, (_, k) => k), perm = t.apply(ids, 'R');
    assert.equal(perm.filter((v, k) => v !== k).length, 4 * n + n * n - (n % 2), n + 'x' + n + ' R moves its layer');
  }
});

test('notation: the big-cube forms read, and sizes refuse what they cannot do', () => {
  const four = X.cube(4), five = X.cube(5);
  const f = (t, s) => X.format(t.parse(s));
  assert.equal(f(four, "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2"), "Rw U2 x Rw U2 Rw U2 Rw' U2 Lw U2");
  assert.equal(f(four, "2R2 U2 2R2 Uw2 2R2 Uw2"), '2R2 U2 2R2 Uw2 2R2 Uw2');
  assert.equal(f(four, "3Rw' r 3r2 2L'"), "3Rw' Rw 3Rw2 2L'");
  assert.equal(f(four, "(R U)2' [R, U]"), "U' R' U' R' R U R' U'");
  assert.equal(f(five, 'M2 E S'), 'M2 E S');
  assert.ok(four.tryParse('M').error, 'a 4x4 has no middle layer');
  assert.ok(four.tryParse('5R').error, 'a 4x4 has four layers');
  assert.ok(four.tryParse('2M').error);
  assert.ok(four.tryParse('Q').error);
  assert.ok(four.tryParse('(((R U)999)999)999').error, 'the same turn limit as cube.js');
  assert.ok(four.tryParse('('.repeat(100000)).error);
  assert.equal(four.parse('R4 U0').length, 0);
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exit(1);
