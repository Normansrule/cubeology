/* The springs in web/motion.js against the textbook second-order response. node tests/js/motion.test.js */
'use strict';
const assert = require('assert');
const M = require('../../web/motion.js');
const spring = M.spring, P = M.PRESETS;

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); }
}
const near = (a, b, tol = 1e-9) => assert(Math.abs(a - b) <= tol, a + ' is not ' + b);
const all = Object.keys(P);

test('starts where it is told', () => all.forEach((k) => {
  const s = spring({ from: 2, to: 5, velocity: 3, ...P[k] });
  near(s.at(0).x, 2); near(s.at(0).v, 3); near(s.at(-5).x, 2);
}));
test('the speed it reports is the slope of where it is', () => all.forEach((k) => {
  const s = spring({ from: 0, to: 1, ...P[k] });
  for (let t = 5; t < 600; t += 37) near(s.at(t).v, (s.at(t + 0.01).x - s.at(t - 0.01).x) / 0.02, 1e-6);
}));
test('is home when it says so, and stays', () => all.forEach((k) => {
  const s = spring({ from: 0, to: 1, ...P[k] });
  assert(s.settled > 0 && s.settled < 3 * P[k].response, k + ' settles in ' + s.settled);
  for (let t = s.settled; t < s.settled + 500; t += 3) assert(Math.abs(s.at(t).x - 1) < 0.002);
}));
test('critical damping never overshoots', () => {
  const s = spring({ from: 0, to: 1, ...P.scrub });
  for (let t = 0; t <= s.settled; t++) assert(s.at(t).x <= 1 + 1e-9, 'at ' + t);
});
test('a turn overshoots by the textbook amount', () => {
  const s = spring({ from: 0, to: 1, ...P.turn }), z = P.turn.damping;
  let top = 0;
  for (let t = 0; t <= 2000; t++) top = Math.max(top, s.at(t).x);
  near(top - 1, Math.exp((-Math.PI * z) / Math.sqrt(1 - z * z)), 1e-3);
});
test('interrupting keeps position and speed', () => all.forEach((k) => {
  const a = spring({ from: 0, to: 1, ...P[k] }).at(90), b = spring({ from: a.x, to: -2, velocity: a.v, ...P[k] }).at(0);
  near(b.x, a.x); near(b.v, a.v);
}));
test('a spring with nowhere to go is already home', () => near(spring({ from: 4, to: 4, ...P.camera }).settled, 0));
test('without a browser, motion is not reduced', () => assert.strictEqual(M.reduced(), false));

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
