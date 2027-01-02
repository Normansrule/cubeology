/* Solving beside the computer (web/beside.js): the turn that went wrong, a lost place, a link to one moment, and the
   stages of a solve.
   node tests/js/beside.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../../web/cube.js'), S = require('../../web/stages.js'), Speed = require('../../web/speed.js'), B = require('../../web/beside.js');
const cases = (n) => JSON.parse(fs.readFileSync(path.join(__dirname, '../vectors', n + '.json'), 'utf8')).cases;
const LIB = Speed.library(cases('oll'), cases('pll'));

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 4).join('\n     ')); }
}
let seed = 20270102;
function rand(n) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); }
function scramble(n) {
  const out = [];
  while (out.length < n) { const m = new C.Move('URFDLB'[rand(6)], 1 + rand(3)); if (!out.length || out[out.length - 1].base !== m.base) out.push(m); }
  return out;
}
function solve(state, how) { const r = how === 'speed' ? Speed.solve(state, LIB) : S.solve(state, how); assert.ok(r.ok); return C.parse(r.moves.join(' ')); }
const text = (s) => s.join('');

test('upright is the engine’s own, for every way of holding a cube', () => {
  const s = C.after(scramble(25));
  for (const a of ['', 'x', 'x2', "x'", 'z', "z'"]) for (const b of ['', 'y', 'y2', "y'"]) { const held = C.apply(s, a + ' ' + b); assert.equal(text(B.upright(held)), text(C.upright(held))); }
});

test('one turn left out, turned the other way, or turned a different amount is named exactly in 194 of 200 solves or more', () => {
  let exact = 0, longest = 0;
  for (let i = 0; i < 200; i++) {
    const start = C.after(scramble(25)), moves = solve(start, 'lbl'), at = rand(moves.length), asked = moves[at];
    const did = [0, 1, 2, 3].filter((t) => t !== asked.turns)[rand(3)];
    const cube = C.apply(C.apply(C.apply(start, moves.slice(0, at)), did ? [new C.Move(asked.base, did)] : []), moves.slice(at + 1));
    const t0 = process.hrtime.bigint(), found = B.slips(start, moves, moves.length, cube);
    longest = Math.max(longest, Number(process.hrtime.bigint() - t0) / 1e6);
    assert.ok(found.some((s) => s.at === at && (s.did ? s.did.turns : 0) === did), 'the real slip is always among them');
    if (found.length === 1) exact++;
  }
  console.log('     named exactly: ' + exact + ' of 200; the longest search took ' + longest.toFixed(0) + ' ms');
  assert.ok(exact >= 194, String(exact));
});

test('a wrong side is found too, and so is a slip in a solve that turns the whole cube', () => {
  for (let i = 0; i < 60; i++) {
    const start = C.after(scramble(25)), moves = solve(start, 'speed'), done = 5 + rand(moves.length - 5), at = rand(done), did = new C.Move('URFDLB'[rand(6)], 1 + rand(3));
    if (String(did) === String(moves[at])) continue;
    const cube = C.apply(C.apply(C.apply(start, moves.slice(0, at)), [did]), moves.slice(at + 1, done));
    const found = B.slips(start, moves, done, C.upright(cube));
    assert.ok(found.some((s) => s.at === at && String(s.did) === String(did)), moves.join(' ') + ' at ' + at);
  }
});

test('each slip that is offered really gives the cube, and each kind is called what it is', () => {
  const start = C.after('R U F'), moves = C.parse("F' U' R' D2 L"), kinds = {};
  for (let at = 0; at < 5; at++) for (const did of [null, ...['', "'", '2'].map((t) => C.parse(moves[at].base + t)[0]), C.parse('B')[0]]) {
    if (String(did) === String(moves[at])) continue;
    const cube = C.apply(C.apply(C.apply(start, moves.slice(0, at)), did ? [did] : []), moves.slice(at + 1));
    for (const s of B.slips(start, moves, 5, cube)) {
      assert.equal(text(C.apply(C.apply(C.apply(start, moves.slice(0, s.at)), s.did ? [s.did] : []), moves.slice(s.at + 1))), text(cube));
      if (s.at === at) kinds[String(s.asked) + '>' + String(s.did)] = s.kind;
    }
  }
  assert.equal(kinds["F'>null"], 'left out'); assert.equal(kinds["F'>F"], 'other way'); assert.equal(kinds["F'>F2"], 'too far');
  assert.equal(kinds['D2>D'], 'not far enough'); assert.equal(kinds['L>B'], 'another side');
});

test('two mistakes that give the same cube are both offered, and a cube no one slip explains gives none', () => {
  const two = B.slips(C.solved(), C.parse('R L R'), 3, C.after('L R'));
  assert.deepEqual(two.map((s) => s.at), [0, 2]);
  assert.deepEqual(B.slips(C.solved(), C.parse('R U F'), 3, C.after('L2 D B2 L U')), []);
  assert.deepEqual(B.slips(C.solved(), [], 0, C.after('R')), []);
});

test('a lost place: the cube is at another turn of the solve', () => {
  const start = C.after(scramble(25)), moves = solve(start, 'lbl');
  assert.equal(B.placeOf(start, moves, 40, C.apply(start, moves.slice(0, 31))), 31);
  assert.equal(B.placeOf(start, moves, 40, C.apply(start, moves.slice(0, 40))), 40);
  assert.equal(B.placeOf(start, moves, 40, C.after('R U R2 F')), -1);
});

test('a link brings back the same moment', () => {
  for (let i = 0; i < 50; i++) {
    const o = { method: ['lbl', 'speed', 'cfop', 'short'][rand(4)], pos: rand(150), start: i % 2 ? C.solved() : C.after(scramble(20)), scramble: i % 3 ? scramble(20) : [], turned: i % 4 ? [] : [{ at: 9, method: 'lbl', moves: scramble(3) }, { at: 20, method: 'short', moves: C.parse("M2 r' x") }] };
    const hash = B.link(o), back = B.readLink(hash);
    assert.ok(/^#[\w./-]+$/.test(hash), 'nothing a chat program would break: ' + hash);
    assert.deepEqual([back.method, back.pos, text(back.start), C.format(back.scramble), back.turned.map((t) => t.at + t.method + C.format(t.moves))],
      [o.method, o.pos, text(o.start), C.format(o.scramble), o.turned.map((t) => t.at + t.method + C.format(t.moves))]);
  }
});

test('a link that was typed, cut short, or made up is not followed', () => {
  const good = '#watch/lbl/3/_/RU-F2';
  assert.ok(B.readLink(good));
  for (const bad of ['#watch', '#watch/lbl', '#watch/lbl/3/_', '#watch/best/3/_/R', '#watch/lbl/-1/_/R', '#watch/lbl/99999/_/R', '#watch/lbl/3/_/R<b>', '#watch/lbl/3/_/(R)9', '#watch/lbl/3/URF/R',
    '#watch/lbl/3/' + 'U'.repeat(54) + '/R', '#watch/lbl/3/_/' + 'RU'.repeat(600), good + '/x.R', good + '/3.lbl.', good + '/3.R', good + '/3.best.R', good + '/3.lbl.R'.repeat(21), '#race/lbl/3/_/R', '']) assert.equal(B.readLink(bad), null, bad);
});

test('the doctor splits the app’s own solves where the app does, whatever color the cross is on', () => {
  for (let i = 0; i < 40; i++) {
    const start = C.after(scramble(25)), r = Speed.solve(start, LIB), moves = C.parse(r.moves.join(' '));
    const spin = ['', 'x2', 'x', "x'", 'z', "z'"][i % 6];
    /* the same solve done on a cube held, and so colored, another way */
    const held = C.relabel(start), turned = C.apply(held, spin), d = B.doctor(turned, C.parse(spin && C.format(C.inverse(C.parse(spin)))).concat(moves), LIB);
    assert.ok(d.known && d.solved);
    assert.equal(d.stages.filter((s) => s.turns).reduce((n, s) => n + s.turns, 0), C.length(moves));
    if (d.stages[0].levels.length === 1) assert.equal(d.stages[0].best, r.steps[0].moves.length); else assert.equal(d.stages[0].best, null, 'nothing fair to compare a cross and a pair with');
    if (d.stages.length === 7) {
      assert.deepEqual(d.stages.map((s) => s.name), ['Cross', 'Pair 1', 'Pair 2', 'Pair 3', 'Pair 4', 'Orient the last layer', 'Permute the last layer']);
      const pairs = r.steps.filter((s) => s.stage === 'First two layers');
      if (pairs.length === 4) d.stages.slice(1, 5).forEach((s, k) => { assert.equal(s.turns, pairs[k].moves.length); assert.equal(s.best, s.turns, 'the app always places the quickest pair'); });
    }
    const ll = B.lastLayer(turned, C.parse(spin && C.format(C.inverse(C.parse(spin)))).concat(moves), d, LIB);
    /* the app keeps its two algorithms apart, so a top turn between them may be counted twice */
    if (ll) assert.ok(ll.best <= ll.yours && ll.best >= ll.yours - 2, ll.best + ' ' + ll.yours);
  }
});

test('published solves split where the people who wrote them down split them', () => {
  const { solves } = require('./published-solves.json');
  let whole = 0, joined = 0;
  for (const p of solves) {
    const name = p.solver + ' ' + p.time, start = C.after(p.scramble), moves = C.parse(p.inspection + ' ' + p.stages.map((s) => s[1]).join(' ')), d = B.doctor(start, moves, LIB);
    let n = C.parse(p.inspection).length;
    const ends = p.stages.map(([label, m]) => { n += C.parse(m).length; return [label, n]; }).filter(([label], i) => p.stages[i + 1] === undefined || p.stages[i + 1][0] !== 'AUF').map((e) => e[1]);
    /* two of them do not solve the cube as they are printed, and the doctor must see that and not guess */
    assert.equal(d.solved, !['3.81', '5.28'].includes(p.time), name);
    if (!d.known) { assert.ok(['3.81', '4.97'].includes(p.time), name); continue; }
    const mine = d.stages.map((s) => s.to);
    for (const to of mine) assert.ok(ends.includes(to), name + ' has no stage that ends at ' + to);
    if (mine.length === ends.length) whole++; else joined++;
    for (const s of d.stages) if (s.best !== null) assert.ok(s.best <= s.turns || s.levels[0] > 5, name + ' ' + s.name);
  }
  /* joined: a pair or the cross was finished by a turn that belongs to the next part, so the two end together */
  console.log('     every stage the same: ' + whole + '; two stages joined: ' + joined + '; of ' + solves.length);
  assert.ok(whole >= 10);
});

test('the doctor does not pretend: a solve without a cross first, and one that does not finish', () => {
  const start = C.after(scramble(20));
  const back = scramble(20), d = B.doctor(C.after(C.inverse(back)), back, LIB);
  assert.equal(d.solved, true); assert.equal(d.known, false); assert.deepEqual(d.stages, []);
  const half = solve(start, 'lbl').slice(0, 50), h = B.doctor(start, half, LIB);
  assert.equal(h.solved, false);
});

test('moves are read out as words, and words are left alone', () => {
  assert.equal(B.speakable("R′ turns the right side. Then U2, F' and B."), 'R prime turns the right side. Then U two, F prime and B.');
  assert.equal(B.speakable("The cube’s top isn't done"), "The cube’s top isn't done");
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
