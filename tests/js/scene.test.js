/* The cube's geometry (web/scene.js) against the sticker engines, and the pieces the staged solver names.
   node tests/js/scene.test.js */
'use strict';
const assert = require('assert');
const C = require('../../web/cube.js'), X = require('../../web/nxn.js'), S = require('../../web/stages.js'), Scene = require('../../web/scene.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
/* a small seeded generator, so a failure can be repeated */
let seed = 20261224;
function rand(n) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }
function scramble(n) {
  const out = [];
  while (out.length < n) { const f = 'URFDLB'[rand(6)]; if (!out.length || out[out.length - 1].base !== f) out.push(new C.Move(f, 1 + rand(3))); }
  return out;
}
const faceTurns = [].concat(...'URFDLB'.split('').map((f) => [f, f + '2', f + "'"]));

test('a solved cube has the right cubies and stickers at every size', () => {
  [[2, 8, 24], [3, 26, 54], [4, 56, 96], [5, 98, 150]].forEach(([n, cubies, stickers]) => {
    const s = Scene.build(n), all = [].concat(...s.cubies.map((c) => c.faces.map((f) => f.sticker)));
    assert.strictEqual(s.cubies.length, cubies);
    assert.strictEqual(new Set(all).size, stickers);
    assert.strictEqual(all.length, stickers);
  });
});

/* carry each sticker along with its cubie's matrix, and read off which place it comes to */
function carried(n, state, turn) {
  const scene = Scene.build(n), m = Scene.pose(scene, turn), out = [], cube = X.cube(n);
  scene.cubies.forEach((c, k) => {
    const at = (v, w) => [0, 1, 2].map((r) => m[16 * k + r] * v[0] + m[16 * k + 4 + r] * v[1] + m[16 * k + 8 + r] * v[2] + w * m[16 * k + 12 + r]);
    const grid = at([0, 0, 0], 1).map((x) => Math.round(x / scene.unit) + 0);
    c.faces.forEach((f) => { out[cube.indexOf(grid, at(f.normal, 0).map((x) => Math.round(x) + 0))] = state[f.sticker]; });
  });
  return out.join('');
}
test('a finished turn lands where the engine says', () => {
  const start = C.after(scramble(20));
  faceTurns.concat(['M', "E'", 'S2', 'x', "y'", 'z2', 'r', "u'", 'f2', 'l', 'd', 'b']).forEach((t) => {
    const mv = C.parse(t)[0], turn = Scene.turnOf(mv);
    turn.angle = Scene.fullAngle(mv);
    assert.strictEqual(carried(3, start, turn), C.applyMove(start, mv).join(''), t);
  });
});
test('and at the other sizes', () => [2, 4, 5].forEach((n) => {
  const cube = X.cube(n), start = cube.after("R U F' L2 D B'");
  ["R", "U'", 'F2', 'x'].concat(n > 2 ? ['Rw', "2L'"] : []).forEach((t) => {
    const mv = cube.parse(t)[0], turn = cube.turning(mv);
    turn.angle = Scene.fullAngle(mv);
    assert.strictEqual(carried(n, start, turn), cube.applyMove(start, mv).join(''), n + ' ' + t);
  });
}));

test('a piece is found wherever it goes', () => {
  const scene = Scene.build(3), names = ['DFR', 'BU', 'FR', 'BLU', 'U'];
  for (let k = 0; k < 200; k++) {
    const state = C.after(scramble(25));
    names.forEach((name) => {
      const found = Scene.stickersOf(state, [name]);
      assert.strictEqual(found.map((i) => state[i]).sort().join(''), name);
      assert(scene.cubies.some((c) => c.faces.length === found.length && c.faces.every((f) => found.includes(f.sticker))), 'one cubie');
    });
  }
});
test('every step names real pieces, says what it does, and brings its piece home', () => {
  const homeOf = (name) => Scene.stickersOf(C.solved(), [name]);
  ['lbl', 'cfop'].forEach((method) => {
    for (let k = 0; k < 100; k++) {
      let state = C.after(scramble(25));
      const r = S.solve(state, method);
      assert(r.ok);
      r.steps.forEach((step) => {
        assert(step.pieces.length >= 1 && step.head && step.say.length > 40 && step.say.length < 230, step.title + ': ' + step.say.length);
        assert(Scene.stickersOf(state, step.pieces).length === step.pieces.join('').length, step.pieces.join());
        state = C.apply(state, step.moves.join(' '));
        if (/^(Cross|First layer|First two layers)$/.test(step.stage) || /^Middle edge/.test(step.title)) {
          step.pieces.forEach((p) => homeOf(p).forEach((i) => assert.strictEqual(state[i], C.SOLVED[i], step.title)));
        }
        if (step.stage === 'Top edges') assert(C.isSolved(state));
      });
    }
  });
});

const HOME = { yaw: -0.62, pitch: 0.5 };
test('the view leans only as far as it must to show a piece', () => {
  const solved = C.solved();
  assert.deepStrictEqual(Scene.leanFor(solved, ['FRU'], HOME), HOME);
  assert.deepStrictEqual(Scene.leanFor(solved, ['BU'], HOME), HOME, 'its top sticker already shows');
  assert.deepStrictEqual(Scene.leanFor(solved, null, HOME), HOME);
  ['BD', 'BDL', 'BL', 'D'].forEach((name) => {
    const v = Scene.leanFor(solved, [name], HOME);
    assert(Scene.facing(solved, name, v) >= Scene.SEEN, name);
    assert(Scene.facing(solved, name, HOME) < Scene.SEEN, name + ' was hidden');
    assert(Math.abs(v.pitch) <= 1.3);
  });
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
