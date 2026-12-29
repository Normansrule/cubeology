/* What Watch says about one move (web/say.js): which side turns, which way, and where the lit piece goes.
   node tests/js/say.test.js */
'use strict';
const assert = require('assert');
const C = require('../../web/cube.js'), S = require('../../web/stages.js'), Say = require('../../web/say.js');
const Speed = require('../../web/speed.js'), LIB = Speed.library(require('../vectors/oll.json').cases, require('../vectors/pll.json').cases);

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
const m = (s) => C.parse(s)[0], home = C.solved();

test('it names the side and the direction', () => {
  assert.strictEqual(Say.move(home, m('R'), null), 'R turns the right side a quarter turn clockwise.');
  assert.strictEqual(Say.move(home, m("U'"), null), 'U′ turns the top a quarter turn counterclockwise.');
  assert.strictEqual(Say.move(home, m('B2'), null), 'B2 turns the back half way round.');
});
test('slices, wide turns, and turning the whole cube are described too', () => {
  assert.match(Say.move(home, m('M'), null), /middle layer between left and right.*the way L turns/);
  assert.match(Say.move(home, m('r'), null), /two layers on the right side/);
  assert.match(Say.move(home, m('x'), null), /whole cube/);
});
test('it says where the piece goes', () => {
  assert.match(Say.move(home, m('R'), ['FRU']), /The yellow, red, and blue corner goes from top front right to top back right\.$/);
  assert.match(Say.move(home, m('F'), ['FU']), /The yellow and blue edge goes from top front to front right\.$/);
});
test('it says when the piece stays, turns in place, or comes home', () => {
  assert.match(Say.move(home, m('L'), ['FRU']), /corner stays where it is\.$/);
  assert.match(Say.move(C.after("R'"), m('R'), ['FRU']), /to top front right, where it belongs\.$/);
  assert.match(Say.move(C.after('F'), m('R'), ['FRU']), /to top front right, its own place, but the wrong way round\.$/);
  assert.match(Say.move(home, m("L'"), null), /counterclockwise, seen from the left\.$/);
});
test('two pieces are both followed, and more are counted', () => {
  assert.match(Say.move(home, m('R'), ['FRU', 'FR']), /corner goes .* The red and blue edge goes /);
  assert.match(Say.move(home, m('R'), ['UR', 'UF', 'UB', 'UL']), /1 of the 4 lit pieces moves\.$/);
  assert.match(Say.move(home, m('U'), ['UR', 'UF', 'UB', 'UL']), /All 4 lit pieces move\.$/);
  assert.match(Say.move(home, m('D'), ['UR', 'UF', 'UB', 'UL']), /None of the lit pieces move\.$/);
});
test('on whole solves every sentence agrees with the engine', () => {
  let said = 0;
  for (const mix of ["R U F' L2 D B R2 U' F D2 L B'", "B2 D2 U' B2 R2 U R2 U' L2 R2 F R F D2 L'"]) for (const how of ['lbl', 'cfop', 'speed']) {
    let st = C.after(mix);
    for (const step of (how === 'speed' ? Speed.solve(st, LIB) : S.solve(st, how)).steps) for (const mv of C.parse(step.moves.join(' '))) {
      const text = Say.move(st, mv, step.pieces), next = C.applyMove(st, mv);
      const at = (s, p) => C.CORNER_FACELETS.concat(C.EDGE_FACELETS).findIndex((f) => f.map((i) => s[i]).sort().join('') === p.split('').sort().join(''));
      if (step.pieces.length === 1) { said++; assert.strictEqual(/stays where it is/.test(text), at(st, step.pieces[0]) === at(next, step.pieces[0]), text); }
      assert.doesNotMatch(text, /undefined|null|NaN/);
      st = next;
    }
  }
  assert(said > 20, 'only ' + said);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
