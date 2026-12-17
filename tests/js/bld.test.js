// Blindfolded solving (web/bld.js with tests/vectors/blind.json): the letters follow the Speffz page's rules, every
// swap and setup does what it is used for, J Perm's two worked examples solve move for move, and the moves the trace
// helper writes solve random cubes by Old Pochmann and by M2, odd ones (parity) included.
// Plain node, nothing to install: node tests/js/bld.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const B = require(path.join(root, 'web', 'bld.js'));
const vec = (name) => JSON.parse(fs.readFileSync(path.join(root, 'tests', 'vectors', name), 'utf8'));
const data = vec('blind.json');
const OP = data.op;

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
/* A uniformly random position a real cube can reach, built piece by piece: any corner and edge arrangement with the
   same parity, any twists summing to a multiple of three, any flips summing to an even number. */
function parityOf(p) {
  const seen = []; let par = 0;
  for (let i = 0; i < p.length; i++) {
    if (seen[i]) continue;
    let j = i, n = 0;
    while (!seen[j]) { seen[j] = true; j = p[j]; n++; }
    par ^= (n - 1) & 1;
  }
  return par;
}
function shuffled(rnd, n) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
function randomState(rnd) {
  const cp = shuffled(rnd, 8), ep = shuffled(rnd, 12);
  if (parityOf(cp) !== parityOf(ep)) [ep[0], ep[1]] = [ep[1], ep[0]];
  const co = Array.from({ length: 8 }, () => rnd(3)), eo = Array.from({ length: 12 }, () => rnd(2));
  co[7] = (30 - co.slice(0, 7).reduce((a, b) => a + b, 0)) % 3;
  eo[11] = eo.slice(0, 11).reduce((a, b) => a + b, 0) % 2;
  const s = C.solved();
  cp.forEach((piece, pos) => {
    for (let k = 0; k < 3; k++) s[C.CORNER_FACELETS[pos][(k + co[pos]) % 3]] = C.SOLVED[C.CORNER_FACELETS[piece][k]];
  });
  ep.forEach((piece, pos) => {
    for (let k = 0; k < 2; k++) s[C.EDGE_FACELETS[pos][(k + eo[pos]) % 2]] = C.SOLVED[C.EDGE_FACELETS[piece][k]];
  });
  return s;
}
const perm = (alg) => C.stickerPerm(C.parse(alg));
const at = (kind, L) => B.stickerOf(kind, L);
function placeSet(kind, L) { return B.placeName(kind, at(kind, L)).split('').sort().join(''); }

test("the letters follow the Speffz page's rules", () => {
  // the page: faces in the order U L F R B D, starting corners UBL, LBU, FLU, RFU, BRU, DLF, clockwise on each face
  const starts = { A: 'UBL', E: 'LBU', I: 'FLU', M: 'RFU', Q: 'BRU', U: 'DLF' };
  for (const [L, place] of Object.entries(starts)) {
    assert.equal(placeSet('corner', L), place.split('').sort().join(''), L + ' is on ' + place);
    assert.equal(B.placeName('corner', at('corner', L))[0], place[0], L + ' is a ' + place[0] + ' sticker');
  }
  // the page: the first letter on the L face is E, on the F face I; U face edges A B C D are UB UR UF UL, clockwise
  assert.deepEqual(['A', 'B', 'C', 'D'].map((L) => B.placeName('edge', at('edge', L))), ['UB', 'UR', 'UF', 'UL']);
  assert.deepEqual(['A', 'B', 'C', 'D'].map((L) => placeSet('corner', L)), ['BLU', 'BRU', 'FRU', 'FLU']);
  assert.equal(C.STICKERS[at('edge', 'E')].face, 4);
  assert.equal(C.STICKERS[at('edge', 'I')].face, 2);
  // 24 of each, every sticker of its kind lettered once, centers never
  for (const kind of ['corner', 'edge']) {
    const ls = Object.values(B.LETTERS[kind]);
    assert.equal(ls.length, 24);
    assert.equal(new Set(ls).size, 24);
  }
  assert.equal(B.letterOf('edge', 4), undefined);
});

test("J Perm's swaps do what the page says, and are the PLL page's T-perm and its Y-perm without the first and last move", () => {
  const pll = Object.fromEntries(vec('pll.json').cases.map((c) => [c.name, c.alg]));
  assert.equal(OP.edge_swap, pll.T);
  assert.equal(C.format(C.parse(OP.corner_swap)), C.format(C.parse(pll.Y).slice(1, -1)));
  const t = perm(OP.edge_swap), y = perm(OP.corner_swap), p = perm(OP.parity);
  // "Swaps UR (buffer) with UL (target)": the buffer's sticker B lands on D and back
  assert.equal(t[at('edge', 'B')], at('edge', 'D'));
  assert.equal(t[at('edge', 'D')], at('edge', 'B'));
  // "Swaps LBU (buffer) with DFR (target)": E lands on V and back
  assert.equal(y[at('corner', 'E')], at('corner', 'V'));
  assert.equal(y[at('corner', 'V')], at('corner', 'E'));
  // what else each moves: the T-perm swaps the corners at UFR and UBR, the corner swap the edges at UB and UL,
  // and the parity algorithm exactly those two swaps together, so it cancels what an odd count leaves behind
  const moved = (q) => Array.from(q).map((v, i) => [i, v]).filter(([i, v]) => i !== v);
  const names = (q) => moved(q).map(([i, v]) => (B.letterOf('corner', i) ? 'c' + B.letterOf('corner', i) + B.letterOf('corner', v) : 'e' + B.letterOf('edge', i) + B.letterOf('edge', v))).sort().join(' ');
  assert.equal(names(t), 'cBC cCB cJN cMQ cNJ cQM eBD eDB eEM eME');
  assert.equal(names(y), 'cAP cEV cKR cPA cRK cVE eAD eDA eEQ eQE');
  assert.equal(names(p), 'cBC cCB cJN cMQ cNJ cQM eAD eDA eEQ eQE');
  // the parity algorithm is the PLL page's Ra-perm without its first rotation, then U'
  assert.equal(C.format(C.parse(OP.parity)), C.format(C.parse(pll.Ra).slice(1).concat(C.parse("U'"))));
});

test('every target letter has one setup; each brings its letter to the target and leaves what the swap also moves', () => {
  const cases = [
    ['edge', OP.edge_setups_from_page, OP.found_by_search.edge_setups, OP.edge_target, ['B', 'M'], OP.edge_moves,
      [at('edge', 'B'), at('edge', 'M')].concat(C.CORNER_FACELETS[0], C.CORNER_FACELETS[3])],
    ['corner', OP.corner_setups_from_page, OP.found_by_search.corner_setups, OP.corner_target, ['A', 'E', 'R'], OP.corner_moves,
      C.CORNER_FACELETS[2].concat(C.EDGE_FACELETS[2], C.EDGE_FACELETS[3])]
  ];
  for (const [kind, page, found, target, buffer, families, keep] of cases) {
    for (const L of Object.keys(found)) assert.ok(!(L in page), kind + ' ' + L + ' is both from the page and searched');
    const all = Object.assign({}, page, found);
    const letters = Object.values(B.LETTERS[kind]).filter((L) => !buffer.includes(L)).sort();
    assert.deepEqual(Object.keys(all).sort(), letters, kind + ' targets');
    for (const [L, setup] of Object.entries(all)) {
      for (const m of C.parse(setup)) {
        const name = 'URFDLB'.includes(m.base) ? m.base : m.base.toUpperCase() + 'w';
        assert.ok(families.includes(name), kind + ' ' + L + ': ' + setup + ' uses ' + name);
      }
      const q = perm(setup);
      assert.equal(q[at(kind, L)], at(kind, target), kind + ' ' + L + ': ' + setup + ' does not bring it to ' + target);
      for (const k of keep) assert.equal(q[k], k, kind + ' ' + L + ': ' + setup + ' moves a sticker the swap needs left alone');
    }
  }
});

test("J Perm's two worked examples: the page's letters and setups solve them, and the helper agrees", () => {
  const conj = (s, a) => (s ? s + ' ' + a + ' ' + B.invert(s) : a);
  for (const ex of OP.examples) {
    const edges = ex.edges.replace(/ /g, '').split(''), corners = ex.corners.replace(/ /g, '').split('');
    assert.equal(edges.length % 2 === 1, ex.parity, 'the page: parity exactly when the edge letters are odd');
    assert.equal(edges.length % 2, corners.length % 2, 'the page: both odd or both even');
    let s = C.after(ex.scramble);
    for (const L of edges) s = C.apply(s, conj(B.setupFor(OP, 'edge', L).setup, OP.edge_swap));
    if (ex.parity) s = C.apply(s, OP.parity);
    for (const L of corners) s = C.apply(s, conj(B.setupFor(OP, 'corner', L).setup, OP.corner_swap));
    assert.ok(C.isSolved(s), 'the page\'s letters solve ' + ex.scramble);
    const r = B.solveOP(C.after(ex.scramble), data);
    assert.ok(r.ok, r.error);
    assert.equal(r.parity, ex.parity);
    assert.equal(r.edges.length % 2, edges.length % 2);
  }
  // a first cycle has no choices in it, so it must match the page letter for letter: example 1's edges begin Q U S
  // (the page: "Red/white is at S, and red/white is the buffer piece"), example 2's corners O U S C V; after that the
  // helper starts each new cycle at the earliest letter, where the page picks freely ("there are many possibilities")
  const r1 = B.solveOP(C.after(OP.examples[0].scramble), data), r2 = B.solveOP(C.after(OP.examples[1].scramble), data);
  assert.deepEqual(r1.edges.slice(0, 3), ['Q', 'U', 'S']);
  assert.deepEqual(r2.corners.slice(0, 5), ['O', 'U', 'S', 'C', 'V']);
  // and example 1's corners start by reaching the buffer at once ("I have already reached the buffer")
  const corners1 = B.trace(C.relabel(C.after(OP.examples[0].scramble)), 'corner', 'E').letters;
  assert.equal(corners1.length, 10);
});

test('the helper\'s Old Pochmann moves solve 600 random cubes, about half of them with parity', () => {
  const rnd = lcg(14);
  let odd = 0;
  for (let i = 0; i < 600; i++) {
    const st = randomState(rnd);
    const r = B.solveOP(st, data);
    assert.ok(r.ok, 'not solved: ' + st.join(''));
    assert.equal(r.edges.length % 2, r.corners.length % 2, 'edge and corner letters are both odd or both even');
    assert.equal(r.parity, r.edges.length % 2 === 1);
    assert.ok(C.isSolved(C.apply(st, r.moves)));
    if (r.parity) odd++;
  }
  assert.ok(odd > 200 && odd < 400, odd + ' of 600 had parity');
});

test("the helper's M2 moves (Old Pochmann corners first) solve 600 random cubes, odd corner counts included", () => {
  const rnd = lcg(15);
  let odd = 0;
  for (let i = 0; i < 600; i++) {
    const st = randomState(rnd);
    const r = B.solveM2(st, data);
    assert.ok(r.ok, 'not solved: ' + st.join(''));
    assert.equal(r.edges.length % 2, 0, 'after the corners the edge letters are always even');
    if (r.oddCorners) odd++;
  }
  assert.ok(odd > 200 && odd < 400, odd + ' of 600 had odd corners');
});

test('the M2 table: every algorithm sends its target to the buffer; the 16 off the M slice are M2 with only the target changed', () => {
  const m2 = perm('M2'), buffer = at('edge', 'U'), bufferOther = at('edge', 'K');
  const byPlace = {};
  for (const L of Object.values(B.LETTERS.edge)) byPlace[B.placeName('edge', at('edge', L))] = L;
  assert.equal(B.placeName('edge', buffer), 'DF');
  for (const [place, alg] of Object.entries(data.m2.targets)) {
    const L = byPlace[place], q = perm(alg);
    assert.ok(L, place + ' is a sticker');
    assert.equal(q[at('edge', L)], buffer, place + ' (' + L + '): its sticker should reach the buffer');
    if ('UB BU UF FU DB BD'.split(' ').includes(place)) continue;
    // like M2, except the buffer trades with this target instead of with UB
    const other = C.EDGE_FACELETS.find((f) => f.includes(at('edge', L))).find((k) => k !== at('edge', L));
    for (let k = 0; k < 54; k++) {
      if (k === at('edge', L) || k === other || k === buffer || k === bufferOther || m2[k] === buffer || m2[k] === bufferOther) continue;
      assert.equal(q[k], m2[k], place + ': sticker ' + k + ' should move as M2 moves it');
    }
  }
  assert.equal(Object.keys(data.m2.targets).length, 22, 'every edge sticker but the buffer\'s two');
});

test('the helper on special cubes: solved, flipped and twisted in place, any color scheme and grip, and impossible ones', () => {
  const solved = B.solveOP(C.solved(), data);
  assert.ok(solved.ok);
  assert.deepEqual([solved.edges, solved.corners, solved.parity], [[], [], false]);
  // two edges flipped in place (UF and UL), and two corners twisted in place
  const flips = C.solved();
  for (const e of [C.EDGE_FACELETS[1], C.EDGE_FACELETS[2]]) [flips[e[0]], flips[e[1]]] = [flips[e[1]], flips[e[0]]];
  const r = B.solveOP(flips, data);
  assert.ok(r.ok);
  assert.equal(r.edges.length, 4);
  assert.deepEqual(r.corners, []);
  // the buffer flipped with one other edge
  const bf = C.solved();
  for (const e of [C.EDGE_FACELETS[0], C.EDGE_FACELETS[5]]) [bf[e[0]], bf[e[1]]] = [bf[e[1]], bf[e[0]]];
  assert.ok(B.solveOP(bf, data).ok && B.solveM2(bf, data).ok);
  // another color scheme, held another way
  const scheme = { U: 'w', R: 'r', F: 'g', D: 'y', L: 'o', B: 'b' };
  const other = C.apply(C.after("R U2 F' L D B2 R' U F"), 'x y').map((c) => scheme[c]);
  assert.ok(B.solveOP(other, data).ok);
  assert.ok(B.solveM2(other, data).ok);
  // a single twisted corner cannot be solved, and the helper says so instead of looping
  const tw = C.solved(), [a, b, c] = C.CORNER_FACELETS[0];
  [tw[a], tw[b], tw[c]] = [tw[c], tw[a], tw[b]];
  const bad = B.solveOP(tw, data);
  assert.equal(bad.ok, false);
  assert.ok(/rule/.test(bad.error));
  // two centers the same color
  const centers = C.solved(); centers[4] = 'R';
  assert.equal(B.solveOP(centers, data).ok, false);
});

console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
if (failures.length) process.exit(1);
