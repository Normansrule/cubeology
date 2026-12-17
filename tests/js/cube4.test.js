// The 4x4 algorithms (tests/vectors/cube4.json), checked on the 4x4 sticker engine (web/nxn.js) against what J Perm's
// page says each does, with everything else each one moves pinned too; and the parity facts the reduction guide
// states, computed. Plain node: node tests/js/cube4.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const S = require(path.join(root, 'web', 'stages.js'));
const X = require(path.join(root, 'web', 'nxn.js'));
const data = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'vectors', 'cube4.json'), 'utf8'));
const four = X.cube(4), five = X.cube(5);
const alg = (id) => data.algs.find((a) => a.id === id).alg;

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
/* what a sequence does to the solved cube, as {"U(3,1)": "F", ...}: each sticker place whose color changed */
function changes(t, moves) {
  const s = t.after(moves), out = {};
  for (const k of t.changed(t.solved(), s)) {
    const st = t.stickers[k];
    out['URFDLB'[st.face] + '(' + st.row + ',' + st.col + ')'] = s[k];
  }
  return out;
}
const solvable3 = (st) => S.solve(st, 'lbl').ok;

test('OLL parity flips the front top edge pair, as the page says, keeps everything below the top layer and every center, and also moves three more top pieces', () => {
  const ch = changes(four, alg('oll-parity'));
  // the flip the page promises: both front top wings turned over
  for (const k of ['U(3,1)', 'U(3,2)']) assert.equal(ch[k], 'F', k);
  for (const k of ['F(0,1)', 'F(0,2)']) assert.equal(ch[k], 'U', k);
  // nothing outside the top layer, and no center, changes
  const s = four.after(alg('oll-parity'));
  for (let k = 0; k < four.count; k++) {
    const st = four.stickers[k];
    if (st.p[1] !== 3) assert.equal(s[k], four.solved()[k], 'below the top layer: ' + k);
    if (four.kindOf(k) === 'center') assert.equal(s[k], four.solved()[k], 'center ' + k);
  }
  // and the rest of what it does, pinned: the two front corners trade places, each twisted, and the left and right
  // top edge pairs trade places; the 3x3 stage after it solves these like any other last-layer case
  assert.deepEqual(ch, {
    'U(3,0)': 'F', 'U(3,1)': 'F', 'U(3,2)': 'F', 'U(3,3)': 'F', 'F(0,0)': 'U', 'F(0,1)': 'U', 'F(0,2)': 'U', 'F(0,3)': 'U',
    'R(0,0)': 'L', 'R(0,1)': 'L', 'R(0,2)': 'L', 'L(0,1)': 'R', 'L(0,2)': 'R', 'L(0,3)': 'R'
  });
  // read as a 3x3, what it leaves cannot happen on a 3x3: that is the parity it fixes
  assert.equal(solvable3(four.asThreeByThree(s)), false);
});

test('PLL parity, followed by U2, swaps the front and back top edge pairs and nothing else; read as a 3x3 that is a lone swap', () => {
  const ch = changes(four, alg('pll-parity') + ' U2');
  assert.deepEqual(ch, { 'F(0,1)': 'B', 'F(0,2)': 'B', 'B(0,1)': 'F', 'B(0,2)': 'F' });
  // a single swap of two edges cannot happen on a 3x3, so doing it once makes a parity case solvable as a 3x3
  assert.equal(solvable3(four.asThreeByThree(four.after(alg('pll-parity')))), false);
  assert.equal(solvable3(four.asThreeByThree(four.after(alg('pll-parity') + ' ' + alg('pll-parity')))), true);
  // without the U2 the top layer is left a half turn out
  assert.equal(Object.keys(changes(four, alg('pll-parity'))).length, 12);
});

test('the flipping algorithm flips the front-right edge pair in place on any size, and keeps the centers, the bottom edges, and the other middle edges', () => {
  for (const t of [X.cube(3), four, five]) {
    const n = t.n, m = t.m, s = t.after(alg('edge-flip')), sol = t.solved();
    for (let k = 0; k < t.count; k++) {
      const st = t.stickers[k], kind = t.kindOf(k), top = st.p[1] === m;
      const frEdge = kind === 'edge' && st.p[0] === m && st.p[2] === m;
      const dfrCorner = kind === 'corner' && st.p[0] === m && st.p[1] === -m && st.p[2] === m;
      if (frEdge) {
        // turned over in place: the F stickers now show R and the R stickers F
        assert.equal(s[k], st.face === 2 ? 'R' : 'F', n + 'x' + n + ' front-right edge ' + k);
      } else if (!top && !dfrCorner) {
        assert.equal(s[k], sol[k], n + 'x' + n + ': ' + kind + ' sticker ' + k + ' should stay');
      }
    }
    // what else it moves, pinned: only top-layer pieces and the bottom front-right corner, none of which the Yau
    // method has solved when it uses this algorithm
    const other = t.changed(sol, s).filter((k) => !(t.kindOf(k) === 'edge' && t.stickers[k].p[0] === m && t.stickers[k].p[2] === m));
    assert.ok(other.every((k) => t.stickers[k].p[1] === m || t.kindOf(k) === 'corner'), n + 'x' + n);
  }
});

test('why a 4x4 has parity: an inner slice turn moves the edge wings in one cycle of four (odd); an outer turn in two (even)', () => {
  assert.deepEqual(four.pieceCycles('2R', 'edge'), [4]);
  assert.deepEqual(four.pieceCycles('R', 'edge'), [4, 4]);
  assert.deepEqual(four.pieceCycles('R', 'corner'), [4]);
  assert.deepEqual(four.pieceCycles('2R', 'corner'), []);
  // the centers: an inner slice moves eight of them, in two cycles of four
  assert.deepEqual(four.pieceCycles('2R', 'center'), [4, 4]);
});

test('a 5x5 always reads as a 3x3 a 3x3 can solve: its corners, middle edges, and middle centers move like a 3x3', () => {
  // so once each edge's wings are paired with their middle piece, the 3x3 stage meets no parity; what a 5x5 can
  // still need is a fix while pairing the last two edges, which cube4.json lists as planned
  const rnd = lcg(55), moves5 = [];
  for (const f of 'URFDLB') moves5.push(f, f + 'w', '2' + f, '3' + f, '3' + f + 'w');
  moves5.push('M', 'E', 'S', 'x', 'y', 'z');
  const suf = ['', "'", '2'];
  let solved = 0;
  for (let i = 0; i < 120; i++) {
    const s5 = five.after(Array.from({ length: 50 }, () => moves5[rnd(moves5.length)] + suf[rnd(3)]).join(' '));
    const r = S.solve(five.asThreeByThree(s5), 'lbl');
    assert.ok(r.ok, '5x5 reduced to an impossible 3x3');
    assert.ok(C.isSolved(C.apply(five.asThreeByThree(s5), r.moves.join(' '))));
    solved++;
  }
  assert.equal(solved, 120);
});

test('turning only the outer layers, a reduced 4x4 or 5x5 acts exactly like a 3x3 (500 random sequences each)', () => {
  const rnd = lcg(404), suf = ['', "'", '2'];
  for (const t of [four, five]) {
    for (let i = 0; i < 500; i++) {
      const seq = Array.from({ length: 25 }, () => 'URFDLB'[rnd(6)] + suf[rnd(3)]).join(' ');
      assert.equal(t.asThreeByThree(t.after(seq)).join(''), C.after(seq).join(''), t.n + 'x' + t.n + ': ' + seq);
    }
  }
  // and on a 5x5 the middle slices M, E, and S act like a 3x3's too
  for (let i = 0; i < 300; i++) {
    const seq = Array.from({ length: 25 }, () => 'URFDLBMES'[rnd(9)] + suf[rnd(3)]).join(' ');
    assert.equal(five.asThreeByThree(five.after(seq)).join(''), C.after(seq).join(''), '5x5: ' + seq);
  }
});

test("the page and the date are recorded, and the 5x5's last-two-edges fix is listed as planned", () => {
  assert.equal(data.source, 'https://jperm.net/4x4');
  assert.equal(data.retrieved, '2026-12-14');
  assert.equal(data.algs.length, 3);
  assert.ok(/no algorithm/.test(data.planned));
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exit(1);
