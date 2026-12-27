/* The lesson files (web/lessons/*.json) and the rules they must keep (web/lesson-model.js). The numbers themselves are
   checked against cube-core in wasm.test.js. node tests/js/lesson-model.test.js */
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const C = require('../../web/cube.js'), L = require('../../web/lesson-model.js');
const DIR = path.join(__dirname, '../../web/lessons');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.json'));
const load = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.stack.split('\n').slice(0, 4).join('\n     ')); }
}
/* a good lesson with one thing changed */
function changed(fn) { const l = load('corner-positions.json'); fn(l); return L.check(l, null).join('\n'); }
const ANSWER = { ok: true, kind: 'corner-positions', lines: [
  { id: 'places', values: { places: '40320' }, holds: true, check: 'counted' }, { id: 'free', values: { free: '6561' }, holds: true, check: 'listed' },
  { id: 'allowed', values: { allowed: '2187' }, holds: true, check: 'counted' }, { id: 'total', values: { total: '88179840' }, holds: true, check: 'counted' }] };

test('every lesson file is clean, is named after its id, and is on the list', () => {
  assert(files.length >= 4);
  for (const f of files) {
    const l = load(f);
    assert.deepStrictEqual(L.check(l, null), [], f);
    assert.strictEqual(l.id + '.json', f);
  }
  assert.deepStrictEqual(L.LIST.slice().sort(), files.map((f) => f.slice(0, -5)).sort());
});
test('a typed result is caught, and the step is named', () => {
  assert.match(changed((l) => { l.segments[1].tex = '8! = 40320'; }), /places.*40320/);
  assert.match(changed((l) => { l.segments[1].tex = '8! = 40{,}320'; }), /places/);
  assert.match(changed((l) => { l.segments[1].tex = '4 \\times 3 = \\sym{p}{12}'; }), /places.*12/);
  assert.match(changed((l) => { l.segments[1].why = 'There are 40,320 of them.'; }), /places.*40,320/);
});
test('a slot the engine has no value for is caught', () => {
  const l = load('corner-positions.json');
  assert.deepStrictEqual(L.check(l, ANSWER), []);
  l.segments[1].tex = '\\sym{p}{8!} = {{nothing}}';
  assert.match(L.check(l, ANSWER).join('\n'), /places.*nothing/);
});
test('a line the engine does not have is caught, and so is one the lesson leaves out', () => {
  const l = load('corner-positions.json');
  l.segments[1].line = 'place';
  const p = L.check(l, ANSWER).join('\n');
  assert.match(p, /no line called place\b/);
  assert.match(p, /never shows the line places/);
});
test('a symbol that is not in the list is caught, and so are two symbols with one color', () => {
  assert.match(changed((l) => { l.segments[1].tex = '\\sym{x}{8!} = {{places}}'; }), /places.*symbol x/);
  assert.match(changed((l) => { l.symbols.t.color = 1; }), /color 1/);
});
test('a symbol cannot be a whole fraction, whose underline would run through it', () => {
  assert.match(changed((l) => { l.segments[1].tex = '\\sym{p}{\\frac{1}{2}} = {{places}}'; }), /places.*fraction/);
});
test('a step without a why, a caption, or a short name is caught', () => {
  for (const k of ['why', 'caption', 'stage']) assert.match(changed((l) => { delete l.segments[2][k]; }), new RegExp('free.*' + k));
});
test('a formula without a line behind it is caught', () => {
  assert.match(changed((l) => { delete l.segments[1].line; }), /places.*line/);
});
test('an acronym must be written out the first time', () => {
  assert.match(changed((l) => { l.segments[0].why = 'This is what OLL does.'; }), /OLL/);
  assert.strictEqual(changed((l) => { l.segments[0].why = 'Orientation of the Last Layer (OLL) turns pieces round.'; l.segments[1].why += ' As in OLL.'; }), '');
});
test('a move or a piece that cannot be read is caught', () => {
  assert.match(changed((l) => { l.segments[0].moves = 'R Q'; }), /travel/);
  assert.match(changed((l) => { l.segments[0].pieces = ['UFD']; }), /travel.*UFD/);
  assert.match(changed((l) => { l.segments[0].broken = 'smash'; }), /travel.*smash/);
});
test('a formula step is one beat, and a step with moves has one for each', () => {
  const l = load('corner-positions.json'), t = L.toTimeline(l);
  assert.strictEqual(t.length, 2 + 4);
  assert.strictEqual(t.beats[2].move, null);
  assert.strictEqual(t.segments[1].title, l.segments[1].caption);
  assert(t.segments.every((s) => s.moves.length || s.ms >= 3000), 'time to read');
});
test('values are filled in with commas, from this line or another, and a missing one is a question mark', () => {
  assert.strictEqual(L.fill('{{places}}', ANSWER, 'places'), '40,320');
  assert.strictEqual(L.fill('a {{total.total}} b', ANSWER, 'places'), 'a 88,179,840 b');
  assert.strictEqual(L.fill('= {{places}}', null, 'places'), '= ?');
  assert.strictEqual(L.tex('{{places}}', ANSWER, 'places'), '40{,}320');
});
test('the pieces lit on a broken cube are the ones that were broken, on a turned cube too', () => {
  const at = (s, p) => C.CORNER_FACELETS.concat(C.EDGE_FACELETS).filter((f) => f.map((i) => s[i]).sort().join('') === p);
  for (const start of [C.solved(), C.after('R U F D')]) for (const how of ['twist', 'flip', 'swap']) {
    const s = L.broken(start, how), changedAt = s.map((x, i) => x !== start[i] ? i : -1).filter((i) => i >= 0);
    const lit = [].concat(...L.brokenPieces(start, how).map((p) => { assert.strictEqual(at(s, p).length, 1); return at(s, p)[0]; }));
    assert(changedAt.length && changedAt.every((i) => lit.includes(i)), how);
  }
});
test('a broken cube uses only real pieces, and each kind breaks what it says', () => {
  const home = C.solved();
  for (const [kind, count] of [['twist', 3], ['flip', 2], ['swap', 2]]) {
    const s = L.broken(home, kind);
    assert.deepStrictEqual(C.impossibleStickers(s), [], kind);
    assert.strictEqual(s.filter((x, i) => x !== home[i]).length, count, kind);
    assert.deepStrictEqual(s.slice().sort(), home.slice().sort());
  }
  assert.deepStrictEqual(home, C.solved(), 'the state given is not touched');
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
