// cube-core's WebAssembly, driven exactly as web/worker.js drives it (the same buffer protocol), and checked against
// the vectors and the page's own engine. Plain node, nothing to install:
//   cargo build --release -p cube-wasm --target wasm32-unknown-unknown
//   node tests/js/wasm.test.js target/wasm32-unknown-unknown/release/cube_wasm.wasm
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..', '..');
const C = require(path.join(root, 'web', 'cube.js'));
const L = require(path.join(root, 'web', 'lesson-model.js'));
const vec = (name) => JSON.parse(fs.readFileSync(path.join(root, 'tests', 'vectors', name), 'utf8'));

const file = process.argv[2];
if (!file || !fs.existsSync(file)) {
  console.error('give the path of cube_wasm.wasm (build it first): ' + (file || '(none)'));
  process.exit(2);
}

(async () => {
  const module = await WebAssembly.compile(fs.readFileSync(file));
  const imports = {};
  for (const imp of WebAssembly.Module.imports(module)) {
    imports[imp.module] = imports[imp.module] || {};
    if (imp.kind === 'function') imports[imp.module][imp.name] = () => { throw new Error('called ' + imp.module + '.' + imp.name); };
  }
  const wasm = (await WebAssembly.instantiate(module, imports)).exports;
  const enc = new TextEncoder(), dec = new TextDecoder();
  function ask(question, input) {
    const bytes = enc.encode(JSON.stringify(input));
    const ptr = wasm.cube_alloc(bytes.length) >>> 0;
    new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
    const out = wasm['cube_' + question](ptr, bytes.length) >>> 0;
    const n = new DataView(wasm.memory.buffer).getUint32(out, true);
    const text = dec.decode(new Uint8Array(wasm.memory.buffer, out + 4, n).slice());
    wasm.cube_free(out, n + 4);
    return JSON.parse(text);
  }

  let passed = 0;
  const failures = [];
  function test(name, fn) {
    try { fn(); passed++; console.log('ok   ' + name); } catch (e) { failures.push(name); console.log('FAIL ' + name + '\n     ' + e.message); }
  }

  test('every question named in the protocol is exported', () => {
    for (const q of ['alloc', 'free', 'warm_up', 'apply', 'check', 'solve', 'scramble', 'analyze', 'recognize', 'perm', 'derive']) {
      assert.equal(typeof wasm['cube_' + q], 'function', 'cube_' + q);
    }
    assert.ok(wasm.memory instanceof WebAssembly.Memory);
  });

  test('every derivation holds, and the largest number arrives whole', () => {
    for (const kind of ['corner-positions', 'cube-positions', 'one-in-twelve', 'eighteen-turns']) {
      const a = ask('derive', { kind });
      assert.ok(a.ok, kind);
      for (const l of a.lines) assert.equal(l.holds, true, kind + ', ' + l.id);
    }
    assert.equal(ask('derive', { kind: 'cube-positions' }).lines.at(-1).values.total, '43252003274489856000');
  });

  test('every lesson asks for lines the engine has, and shows all of them', () => {
    for (const id of L.LIST) {
      const lesson = JSON.parse(fs.readFileSync(path.join(root, 'web', 'lessons', id + '.json'), 'utf8'));
      assert.deepEqual(L.check(lesson, ask('derive', { kind: lesson.derive })), [], id);
    }
  });

  test('the cubes the lessons break by hand break the rule they say', () => {
    const rules = ['twist', 'flip', 'swap'].map((how) => ask('check', { facelets: L.broken(C.solved(), how).join('') }));
    assert.deepEqual(rules.map((a) => a.solvable), [false, false, false]);
    assert.deepEqual(rules.map((a) => a.rule), ['twist', 'flip', 'parity']);
  });

  test('apply matches the vectors', () => {
    const moves = vec('moves.json');
    for (const k of Object.keys(moves)) assert.equal(ask('apply', { moves: k }).facelets, moves[k], k);
  });

  test('check names the rule the vectors name', () => {
    for (const c of vec('solvable.json')) {
      const a = ask('check', { facelets: c.facelets });
      assert.equal(a.rule, c.rule, c.name);
      assert.equal(a.detail, c.detail, c.name);
      assert.ok(a.reason.length > 20, c.name);
    }
  });

  test('solve solves every reference scramble, and the solutions are face turns', () => {
    const t0 = Date.now();
    let longest = 0;
    for (const c of vec('scrambles.json')) {
      const a = ask('solve', { facelets: c.facelets });
      assert.ok(a.ok && a.solvable, c.scramble);
      const after = C.apply(c.facelets.split(''), a.solution);
      assert.ok(C.isSolved(after), 'not solved: ' + c.scramble);
      longest = Math.max(longest, a.length);
    }
    console.log('     (120 solves in ' + (Date.now() - t0) + ' ms, the first one building the tables; longest ' + longest + ')');
  });

  test('a scramble reaches the cube it names, and the same seed gives the same scramble', () => {
    const a = ask('scramble', { seed: '12345' }), b = ask('scramble', { seed: '12345' });
    assert.deepEqual(a, b);
    assert.equal(C.after(a.scramble).join(''), a.facelets);
    assert.equal(ask('check', { facelets: a.facelets }).solvable, true);
  });

  test('analyze gives the orders the lesson quotes', () => {
    for (const [seq, n] of [['R', 4], ["R U R' U'", 6], ['R U', 105], ["R U2 D' B D'", 1260]]) assert.equal(ask('analyze', { moves: seq }).order, n, seq);
    const c = ask('analyze', { moves: "[R' D' R, U]" }).pieces;
    assert.equal(c.corners.reduce((s, x) => s + x.positions.length, 0), 3);
    assert.equal(c.edges.length, 0);
  });

  test('recognize names every PLL and OLL case in the vectors from its own algorithm', () => {
    for (const p of vec('pll.json').cases) assert.equal(ask('recognize', { alg: p.alg }).case.name, p.name);
    for (const o of vec('oll.json').cases) assert.equal(ask('recognize', { alg: o.alg }).case.number, o.number);
    const set = ask('recognize', { facelets: C.caseOf("R U R' U' R' F R2 U' R' U' R U R' F'").join('') });
    assert.equal(set.stage, 'pll');
    assert.equal(set.case.name, 'T');
  });

  test("the permutation demos give the lesson's numbers", () => {
    assert.equal(ask('perm', { demo: 'riffle', cards: 52, out: true }).order, 8);
    assert.equal(ask('perm', { demo: 'riffle', cards: 52, out: false }).order, 52);
    assert.equal(ask('perm', { demo: 'derangements', n: 10 }).derangements, '1334961');
    assert.equal(ask('perm', { demo: 'factorial', n: 10 }).factorial, '3628800');
    assert.equal(ask('perm', { demo: 'factorial', n: 35 }).factorial, null);
    assert.equal(ask('perm', { demo: 'positions' }).positions_3x3, vec('group.json').positions_3x3);
    const solved = Array.from({ length: 15 }, (_, i) => i + 1).concat([0]);
    assert.equal(ask('perm', { demo: 'fifteen', tiles: solved }).solvable, true);
    const swapped = solved.slice(); [swapped[13], swapped[14]] = [swapped[14], swapped[13]];
    assert.equal(ask('perm', { demo: 'fifteen', tiles: swapped }).solvable, false);
    const check = ask('perm', { demo: 'isbn10_check', first9: '030640615' }).check;
    assert.equal(ask('perm', { demo: 'isbn', isbn: '030640615' + check }).isbn10, true);
  });

  test('bad requests are refused in the same shape', () => {
    assert.equal(ask('perm', { demo: 'nonsense' }).ok, false);
    assert.equal(ask('solve', {}).ok, false);
    assert.equal(ask('apply', { moves: 'R Q' }).ok, false);
    // limits: a short text that would expand to billions of turns, nesting past the stack, a 16 for the blank
    assert.equal(ask('apply', { moves: '(((R U)999)999)999' }).ok, false);
    assert.equal(ask('analyze', { moves: '('.repeat(50000) }).ok, false);
    const sixteen = Array.from({ length: 16 }, (_, i) => i + 1);
    assert.equal(ask('perm', { demo: 'fifteen', tiles: sixteen }).ok, false);
    // and the engine still answers afterward
    assert.equal(ask('analyze', { moves: 'R U' }).order, 105);
  });

  console.log('\n' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) process.exit(1);
})();
