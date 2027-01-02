/* A solve as beats (web/timeline.js): seeking always agrees with the engine, and one player runs at a time.
   node tests/js/timeline.test.js */
'use strict';
const assert = require('assert');
const C = require('../../web/cube.js'), S = require('../../web/stages.js'), T = require('../../web/timeline.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 3).join('\n     ')); }
}
let seed = 7;
function rand(n) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }
function scramble(n) {
  const out = [];
  while (out.length < n) { const f = 'URFDLB'[rand(6)]; if (!out.length || out[out.length - 1].base !== f) out.push(new C.Move(f, 1 + rand(3))); }
  return out;
}
function solve(method) {
  const mix = scramble(21), r = S.solve(C.after(mix), method);
  const segments = [{ id: 'scramble', kind: 'scramble', stage: 'Scramble', moves: mix, pieces: [] }]
    .concat(r.steps.map((s, i) => ({ id: 's' + i, kind: 'solve', stage: s.stage, title: s.head, why: s.say, moves: C.parse(s.moves.join(' ')), pieces: s.pieces })));
  return T.build(C.solved(), segments);
}

test('seeking anywhere matches the engine, forward or back, and the end is solved', () => {
  for (let k = 0; k < 50; k++) {
    const t = solve(k % 2 ? 'lbl' : 'cfop'), states = [C.solved().join('')];
    let st = C.solved();
    t.beats.forEach((b) => { st = C.applyMove(st, b.move); states.push(st.join('')); });
    for (let p = t.length; p >= 0; p--) assert.strictEqual(t.stateAt(p).join(''), states[p], 'at ' + p);
    assert.strictEqual(t.stateAt(rand(t.length)).length, 54);
    assert(C.isSolved(t.stateAt(t.length)));
  }
});
test('a segment knows where it starts and what plays in it', () => {
  const t = solve('lbl');
  let at = 0;
  t.segments.forEach((s) => {
    assert.strictEqual(t.startOf(s), at);
    for (let k = 0; k < s.moves.length; k++) assert.strictEqual(t.segmentAt(at + k), s);
    at += s.moves.length;
  });
  assert.strictEqual(at, t.length);
  assert.strictEqual(t.segmentAt(t.length), t.segments[t.segments.length - 1], 'the end belongs to the last step');
});
test('an empty segment is one beat with no move', () => {
  const t = T.build(C.solved(), [{ id: 'a', kind: 'line', moves: [] }, { id: 'b', kind: 'solve', moves: C.parse('R U') }]);
  assert.strictEqual(t.length, 3);
  assert.strictEqual(t.beats[0].move, null);
  assert.deepStrictEqual(t.stateAt(1), C.solved());
  assert.strictEqual(t.startOf(t.segments[1]), 1);
});
test('seeking past either end stops there', () => {
  const t = solve('cfop');
  assert.strictEqual(t.clamp(-5), 0); assert.strictEqual(t.clamp(1e6), t.length); assert.strictEqual(t.clamp(2.6), 3);
  assert.deepStrictEqual(t.stateAt(-5), t.stateAt(0)); assert.deepStrictEqual(t.stateAt(1e6), t.stateAt(t.length));
});

/* ---------- the player, on a clock the test turns by hand ---------- */
function rig(t, opts) {
  let now = 0, next = null, id = 0;
  const view = { state: null, shown: [], hold(s, m, f) { this.state = s; this.shown.push([m ? String(m) : null, f || 0]); }, crossfade() { this.fades = (this.fades || 0) + 1; } };
  const clock = { now: () => now, ask: (fn) => { assert(!next, 'only one frame is ever waiting'); next = fn; return ++id; }, cancel: () => { next = null; } };
  const player = T.player(t, Object.assign({ view, clock, reduced: () => false }, opts));
  const run = (ms) => { for (const end = now + ms; now < end; ) { now += 16; const f = next; next = null; if (f) f(now); } };
  const right = () => assert.strictEqual(view.state.join(''), t.stateAt(player.pos).join(''), 'the picture matches the position');
  return { player, view, run, right, waiting: () => !!next };
}
test('playing goes to the end, and the picture matches', () => {
  const t = solve('lbl'), r = rig(t);
  r.player.setSpeed('fast'); r.player.play(); r.run(400 * t.length);
  assert.strictEqual(r.player.pos, t.length); assert.strictEqual(r.player.playing, false); r.right();
  assert.strictEqual(r.waiting(), false, 'and then it rests');
});
test('back undoes next from every position', () => {
  const t = solve('cfop'), r = rig(t);
  for (let p = 0; p < t.length; p++) {
    r.player.seek(p); r.run(1500); r.right();
    r.player.next(); r.run(1500); assert.strictEqual(r.player.pos, p + 1); r.right();
    r.player.back(); r.run(1500); assert.strictEqual(r.player.pos, p); r.right();
  }
});
test('pressing next quickly loses no move', () => {
  const t = solve('lbl'), r = rig(t);
  for (let k = 0; k < 9; k++) { r.player.next(); r.run(32); }
  r.run(2000); assert.strictEqual(r.player.pos, 9); r.right();
});
test('pausing finishes the turn under way and no more', () => {
  const t = solve('lbl'), r = rig(t);
  r.player.play(); r.run(100); r.player.pause(); r.run(5000);
  assert.strictEqual(r.player.pos, 1); r.right();
});
test('steps go to the start of the next and of this one', () => {
  const t = solve('lbl'), r = rig(t), at = (k) => t.startOf(t.segments[k]);
  r.player.nextStep(); r.run(2000); assert.strictEqual(r.player.pos, at(1));
  r.player.nextStep(); r.run(2000); assert.strictEqual(r.player.pos, at(2));
  r.player.seek(at(3) + 1); r.run(2000); r.player.prevStep(); r.run(2000);
  assert.strictEqual(r.player.pos, t.segments[3].moves.length > 1 ? at(3) : at(3)); r.right();
  r.player.prevStep(); r.run(2000); assert.strictEqual(r.player.pos, at(2)); r.right();
});
test('it waits at the start of a step when asked to, and says so', () => {
  const t = solve('lbl'), said = [], r = rig(t, { hold: (s) => (s.kind === 'solve' ? 900 : 0), onChange: (p) => said.push(p.mode) });
  r.player.seek(21); r.run(1000); r.player.play(); r.run(500);
  assert.strictEqual(r.player.pos, 21); assert.strictEqual(r.player.mode, 'hold');
  r.run(1200); assert(r.player.pos >= 21 && r.player.mode === 'turn' || r.player.pos > 21);
  assert(said.includes('hold') && said.includes('turn'));
});
test('scrubbing follows a moving target and lands on it', () => {
  const t = solve('lbl'), r = rig(t);
  r.player.seek(60); r.run(80); r.player.seek(12); r.run(48); r.player.seek(30); r.run(2000);
  assert.strictEqual(r.player.pos, 30); r.right();
  assert(r.view.shown.some(([m, f]) => m && f > 0 && f < 1), 'layers were seen part of the way round');
});
test('with less motion nothing sweeps: every change is a fade', () => {
  const t = solve('lbl'), r = rig(t, { reduced: () => true });
  r.player.seek(40); r.run(50); assert.strictEqual(r.player.pos, 40); r.right();
  r.player.play(); r.run(2000); r.player.pause(); r.run(2000); r.right();
  assert(r.player.pos > 40 && r.view.fades > 1 && r.view.shown.every(([, f]) => f === 0));
});
test('a step over a beat with no move happens at once, both ways', () => {
  const t = T.build(C.solved(), [{ id: 'a', kind: 'line', moves: [] }, { id: 'b', kind: 'line', moves: C.parse('R') }, { id: 'c', kind: 'line', moves: [] }]), r = rig(t);
  r.player.next(); assert.strictEqual(r.player.pos, 1); assert.strictEqual(r.waiting(), false); r.right();
  r.player.next(); assert.strictEqual(r.waiting(), true, 'a move still turns'); r.run(1500);
  r.player.next(); assert.strictEqual(r.player.pos, 3); r.right();
  r.player.back(); assert.strictEqual(r.player.pos, 2); assert.strictEqual(r.waiting(), false); r.right();
});
test('dressing a step changes the picture and never the cube underneath', () => {
  const t = T.build(C.solved(), [{ id: 'a', kind: 'line', moves: C.parse('R') }, { id: 'b', kind: 'line', moves: [], odd: true }, { id: 'c', kind: 'line', moves: C.parse('U') }]);
  const r = rig(t, { dress: (s, seg) => (seg.odd ? s.map(() => 'U') : s) });
  r.player.seek(1); r.run(2000); assert(r.view.state.every((x) => x === 'U'));
  assert.notDeepStrictEqual(t.stateAt(1), r.view.state);
  r.player.next(); r.run(1500); r.right();
  r.player.end(); r.run(2000); r.right(); assert.deepStrictEqual(t.stateAt(3), C.after('R U'));
  r.player.start(); r.run(2000); assert.strictEqual(r.player.pos, 0); r.right();
});
test('landing stops at once, at the end of the turn that was under way', () => {
  const t = solve('lbl'), r = rig(t);
  r.player.play(); r.run(700);
  const at = r.player.pos, going = r.player.mode === 'turn';
  assert.strictEqual(r.player.land(), at + (going ? 1 : 0));
  assert.strictEqual(r.player.playing, false); assert.strictEqual(r.player.mode, 'rest'); r.right();
  r.player.seek(40); r.run(30); assert.strictEqual(r.player.land(), 40); r.right();
});
test('a hold with no end waits until it is released, and a pause ends it too', () => {
  const t = T.build(C.solved(), [{ id: 'a', kind: 'solve', moves: C.parse('R U') }, { id: 'b', kind: 'solve', moves: C.parse('F') }]);
  const r = rig(t, { hold: (s) => (s.id === 'b' ? Infinity : 0) });
  r.player.play(); r.run(20000);
  assert.strictEqual(r.player.mode, 'hold'); assert.strictEqual(r.player.pos, 2);
  r.player.pause(); assert.strictEqual(r.player.mode, 'rest');
  r.player.play(); r.run(5000); assert.strictEqual(r.player.mode, 'hold');
  r.player.release(); r.run(2000); assert.strictEqual(r.player.pos, 3); r.right();
  r.player.release();
});
test('a player can begin anywhere, keep its own pace, and tell the view which beat it is drawing', () => {
  const t = T.build(C.solved(), [{ id: 'a', kind: 'solve', moves: C.parse('R U2 F') }]), beats = [];
  const r = rig(t, { at: 1, pace: () => 50 });
  assert.strictEqual(r.player.pos, 1); r.right();
  const hold = r.view.hold; r.view.hold = function (s, m, f, k) { beats.push(k); hold.call(r.view, s, m, f, k); };
  r.player.next(); r.run(70); assert.strictEqual(r.player.pos, 2, 'a half turn took the pace it was given'); r.right();
  assert(beats.every((k) => k === 1 || k === 2) && beats.includes(1));
});
test('a player that was put away stays still', () => {
  const t = solve('lbl'), r = rig(t);
  r.player.play(); r.run(100); r.player.dispose(); const n = r.view.shown.length;
  r.player.play(); r.player.next(); r.player.seek(9); r.run(3000);
  assert.strictEqual(r.view.shown.length, n); assert.strictEqual(r.waiting(), false);
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
